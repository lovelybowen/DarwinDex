import { navigate } from '../../_lib/player-page'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi } from '../auth'
import handheld from '@darwindex/ui/handheld.module.css'
import { Feedback, type FeedbackCard } from './form'
import s from './feedback.module.css'

type Session = components['schemas']['PlayerSession']
type Draft = { owner: string; tag?: string; card?: FeedbackCard; recheck?: boolean; slot?: string }
type Actions = {
  restore?: { id: string; slot: string }
  attach: (card: FeedbackCard) => void
  open: (card?: FeedbackCard) => void
  revoke: (id: string, offline?: boolean) => void
}
const Context = createContext<Actions | null>(null)
export function useFeedback() {
  return useContext(Context)!
}

type Props = {
  children: ReactNode
  english: boolean
  session?: Session
  checking: boolean
  retrySession?: () => void
  signIn: () => void
}
export function FeedbackScope({ children, english, session, checking, retrySession, signIn }: Props) {
  const [draft, setDraft] = useState<Draft>()
  const current =
    session && draft && draft.owner === session.player.id && draft.tag === session.sessionTag
  const suspended = (checking || !!retrySession) && !session
  const card = draft?.card
  useEffect(() => {
    if (!draft) return
    if (!retrySession) {
      if (!current || !card || card.art || draft.recheck || draft.slot) return
      const restore = () => setDraft({ ...draft, recheck: true })
      window.addEventListener('online', restore)
      return () => window.removeEventListener('online', restore)
    }
    const reconnect = () => {
      if (!document.hidden) retrySession()
    }
    const timer = window.setTimeout(reconnect, 5000)
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', reconnect)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', reconnect)
      document.removeEventListener('visibilitychange', reconnect)
    }
  }, [draft, card, current, retrySession])
  useEffect(() => {
    if (!draft) return
    if (!current && !suspended) {
      setDraft(undefined)
      return
    }
    if (!session) {
      if (!draft.tag) setDraft(undefined)
      else if (card && !draft.recheck)
        setDraft({ ...draft, card: { id: card.id }, slot: undefined, recheck: true })
      return
    }
    if (!card || !draft.recheck) return
    const { owner } = draft
    const { id } = card
    const controller = new AbortController()
    const check = async () => {
      try {
        const { response, data } = await playerApi.GET('/v1/player/cards/{id}/feedback-source', {
          params: {
            header: { 'x-player-id': owner },
            path: { id },
          },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        })
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) return signIn()
        if (response.status === 404) {
          navigate('profile', true)
          return setDraft(undefined)
        }
        if (data) return setDraft({ ...draft, slot: data.slot, recheck: false })
      } catch {
        if (controller.signal.aborted) return
      }
      setDraft({ ...draft, recheck: false })
    }
    void check()
    return () => controller.abort()
  }, [draft, card, session, current, suspended, signIn])
  const actions: Actions = {
    restore: current && card && draft.slot ? { id: card.id, slot: draft.slot } : undefined,
    attach(summary) {
      setDraft((previous) =>
        previous?.slot && previous.card?.id === summary.id && !previous.card.art
          ? { ...previous, card: summary }
          : previous,
      )
    },
    open(card) {
      if (!session) return
      setDraft({ owner: session.player.id, tag: session.sessionTag, card })
    },
    revoke(id, offline) {
      setDraft((previous) =>
        previous?.card?.id !== id
          ? previous
          : offline
            ? { ...previous, card: { id }, slot: undefined, recheck: true }
            : undefined,
      )
    },
  }
  return (
    <Context.Provider value={actions}>
      {!(current && draft.recheck) && children}
      {draft && (current || suspended) && (
        <div lang={english ? 'en' : 'zh-CN'} className={handheld.shell + ' ' + s.host}>
          <Feedback
            playerId={draft.owner}
            english={english}
            signIn={signIn}
            back={() => setDraft(undefined)}
            card={card}
            suspended={!current || !!draft.recheck}
          />
        </div>
      )}
    </Context.Provider>
  )
}
