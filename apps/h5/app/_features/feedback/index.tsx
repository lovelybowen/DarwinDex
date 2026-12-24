import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import handheld from '@darwindex/ui/handheld.module.css'
import { Toast } from '../../_ui/toast'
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
  const [receipt, setReceipt] = useState<Draft>()
  const clearReceipt = useCallback(() => setReceipt(undefined), [])
  const belongsToSession = (value?: Draft) =>
    !!session && value?.owner === session.player.id && value.tag === session.sessionTag
  const current = belongsToSession(draft)
  const showReceipt = belongsToSession(receipt)
  const suspended = (checking || !!retrySession) && !session
  useEffect(() => {
    if (!draft || !retrySession) return
    const reconnect = () => {
      if (!document.hidden) retrySession()
    }
    const timer = window.setTimeout(reconnect, 5000)
    return () => clearTimeout(timer)
  }, [draft, retrySession])
  useEffect(() => {
    if (draft && !current && (!suspended || !draft.tag)) setDraft(undefined)
  }, [draft, current, suspended])
  useEffect(() => {
    if (receipt && !showReceipt) clearReceipt()
  }, [receipt, showReceipt, clearReceipt])
  const actions: Actions = {
    open() {
      setReceipt(undefined)
      if (session) setDraft({ owner: session.player.id, tag: session.sessionTag })
    },
  }
  return (
    <Context.Provider value={actions}>
      {children}
      <Toast
        message={showReceipt ? (english ? 'Thanks for your feedback!' : '感谢你的反馈！') : undefined}
        clear={clearReceipt}
      />
      {draft && (current || suspended) && (
        <div lang={english ? 'en' : 'zh-CN'} className={handheld.shell + ' ' + s.host}>
          <Feedback
            playerId={draft.owner}
            english={english}
            signIn={signIn}
            back={() => setDraft(undefined)}
            sent={() => {
              setDraft(undefined)
              setReceipt(draft)
            }}
            suspended={!current}
          />
        </div>
      )}
    </Context.Provider>
  )
}
