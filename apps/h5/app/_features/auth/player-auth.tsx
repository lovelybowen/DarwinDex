import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import { navigate, usePlayerPage } from '../../_lib/player-page'
import { Loading } from '../../_ui/loading'
import { Recovery } from '../../_ui/recovery'
import { Toast } from '../../_ui/toast'
import { authApi } from './client'
import { usePlayerSession, type usePlayerTabs } from './player-session'
import { SignIn } from './sign-in'

type PlayerAccess = {
  sessionTag?: string
  player: components['schemas']['PlayerSession']['player']
  signIn: () => void
  busy: boolean
  notice: ReactNode
  logout: () => void
}

export function PlayerAuth({
  tabs,
  english,
  onExpire,
  scope: Scope,
  children,
}: {
  tabs: ReturnType<typeof usePlayerTabs>
  english: boolean
  onExpire: () => void
  scope: ComponentType<{
    children: ReactNode
    english: boolean
    session?: components['schemas']['PlayerSession']
    checking: boolean
    retrySession?: () => void
    signIn: () => void
  }>
  children: (access: PlayerAccess) => ReactNode
}) {
  const { session, checking, unavailable, expire, retry, sessionExpired } = usePlayerSession()
  const page = usePlayerPage()
  const privatePage = page && page !== 'verify-email'
  useEffect(() => {
    if (checking || unavailable) return
    if (session && !privatePage) navigate('scanner', true)
    if (!session && (privatePage || location.pathname === '/')) {
      if (location.pathname === '/') history.replaceState(null, '', '/login' + location.hash)
      else navigate('login', true)
    }
  }, [checking, session, privatePage, unavailable])
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')
  const busy = checking || signingOut
  const clearError = useCallback(() => setError(''), [])
  useEffect(() => {
    if (sessionExpired) setError('session_expired')
  }, [sessionExpired])

  const signIn = useCallback(() => {
    expire()
    onExpire()
  }, [expire, onExpire])

  async function logout() {
    if (busy || !session) return
    setError('')
    setSigningOut(true)
    const signal = tabs.beginMutation()
    try {
      const { response } = await authApi.DELETE('/v1/player/session', {
        params: { header: { 'x-player-session': session.sessionTag } },
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      })
      if (signal.aborted) return
      if (response.status === 403) return signIn()
      if (!response.ok) return setError('logout')
      tabs.sessionChanged()
    } catch {
      setError('logout')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <Scope
      english={english}
      session={session}
      checking={checking}
      retrySession={unavailable && !checking ? retry : undefined}
      signIn={signIn}
    >
      {unavailable ? (
        <Recovery kind="connection" english={english} retry={retry} busy={checking} />
      ) : checking && privatePage ? (
        <Loading placement="page">{english ? 'Loading…' : '正在加载…'}</Loading>
      ) : !session ? (
        <SignIn tabs={tabs} english={english} pending={busy} error={error} setError={setError} />
      ) : (
        children({
          sessionTag: session.sessionTag,
          player: session.player,
          signIn,
          busy,
          notice: (
            <>
              {busy && <Loading placement="page">{english ? 'Loading…' : '正在加载…'}</Loading>}
              <Toast
                tone="error"
                clear={clearError}
                message={
                  error === 'logout'
                    ? english
                      ? 'Sign-out not confirmed. Retry.'
                      : '未能确认退出，请重试。'
                    : undefined
                }
              />
            </>
          ),
          logout,
        })
      )}
    </Scope>
  )
}
