import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import handheld from '@darwindex/ui/handheld.module.css'
import { Feedback } from './form'
import s from './feedback.module.css'

type Session = components['schemas']['PlayerSession']
type Draft = { owner: string; tag?: string }
type Actions = { open: () => void }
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
  useEffect(() => {
    if (!draft || !retrySession) return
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
  }, [draft, retrySession])
  useEffect(() => {
    if (draft && !current && (!suspended || !draft.tag)) setDraft(undefined)
  }, [draft, current, suspended])
  const actions: Actions = {
    open() {
      if (session) setDraft({ owner: session.player.id, tag: session.sessionTag })
    },
  }
  return (
    <Context.Provider value={actions}>
      {children}
      {draft && (current || suspended) && (
        <div lang={english ? 'en' : 'zh-CN'} className={handheld.shell + ' ' + s.host}>
          <Feedback
            playerId={draft.owner}
            english={english}
            signIn={signIn}
            back={() => setDraft(undefined)}
            suspended={!current}
          />
        </div>
      )}
    </Context.Provider>
  )
}
