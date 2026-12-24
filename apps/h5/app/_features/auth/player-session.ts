import { navigate } from '../../_lib/player-page'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { saveChallenge } from './login-challenge'
import { authApi } from './client'

type Session = components['schemas']['PlayerSession']
const eventName = 'player-session'

function discardSubmissions(keepPlayerId?: string) {
  let storage: Storage
  try {
    storage = sessionStorage
  } catch {
    return // Storage may be unavailable in private browsing.
  }
  for (const key of Object.keys(storage)) {
    if (
      key.startsWith('submission.') &&
      (!keepPlayerId || !key.startsWith('submission.' + keepPlayerId + '.'))
    )
      storage.removeItem(key)
  }
}

export function usePlayerTabs() {
  const events = useRef<BroadcastChannel | null>(null)
  const mutation = useRef<AbortController | null>(null)
  const [revision, refresh] = useState(0)
  const reset = useCallback(() => {
    mutation.current?.abort()
    discardSubmissions()
    saveChallenge()
    navigate('scanner', true)
    refresh((n) => n + 1)
  }, [])
  useEffect(() => {
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(eventName) : null
    events.current = channel
    if (channel) channel.onmessage = reset
    const storage = (event: StorageEvent) => {
      if (event.key === eventName || event.key === null) reset()
    }
    window.addEventListener('storage', storage)
    return () => {
      mutation.current?.abort()
      events.current = null
      channel?.close()
      window.removeEventListener('storage', storage)
    }
  }, [reset])

  function beginMutation() {
    mutation.current?.abort()
    mutation.current = new AbortController()
    return mutation.current.signal
  }

  function sessionChanged() {
    reset()
    if (events.current) events.current.postMessage('changed')
    else localStorage.setItem(eventName, crypto.randomUUID())
  }
  return { revision, beginMutation, sessionChanged }
}

export function usePlayerSession() {
  const [session, setSession] = useState<Session>()
  const [authenticated, setAuthenticated] = useState(false)
  const [expired, setExpired] = useState(false)
  const [checking, setChecking] = useState(true)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setChecking(true)
    setAttempt((value) => value + 1)
  }, [])

  const expire = useCallback(() => {
    discardSubmissions()
    setSession(undefined)
    setUnavailable(false)
    setExpired(true)
    setChecking(false)
  }, [])

  useEffect(() => {
    if (expired) return
    let controller: AbortController | undefined
    let timer: number | undefined
    let recheckOnResume = true
    let suspended = false

    function cancel() {
      controller?.abort()
      clearTimeout(timer)
    }
    function hide() {
      suspended = true
      if (!recheckOnResume) return
      cancel()
      setSession(undefined)
      setChecking(true)
    }
    function resume() {
      if (document.hidden || !suspended) return
      suspended = false
      if (recheckOnResume) void check()
    }
    function deadline(at: number) {
      if (!Number.isFinite(at)) return
      const remaining = at - Date.now()
      // Both player lifetimes exceed the largest browser timer. Never poll to renew idle tabs.
      if (remaining > 0) timer = window.setTimeout(() => deadline(at), Math.min(remaining, 2147483647))
      else expire()
    }
    async function check() {
      controller = new AbortController()
      const { signal } = controller
      try {
        const { data, response } = await authApi.GET('/v1/player/session', {
          params: { header: { 'x-player-entry': 'foreground' } },
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        })
        if (signal.aborted) return
        if (!data) {
          recheckOnResume = false
          if (response.status === 401 || response.status === 403) expire()
          else setUnavailable(true)
          return
        }
        if (Date.parse(data.expiresAt) <= Date.now()) return expire()
        saveChallenge()
        discardSubmissions(data.player.id)
        setAuthenticated(true)
        setUnavailable(false)
        setSession(data)
        deadline(Date.parse(data.expiresAt))
      } catch {
        if (!signal.aborted) {
          recheckOnResume = false
          setUnavailable(true)
        }
      } finally {
        if (!signal.aborted) setChecking(false)
      }
    }
    const change = () => (document.hidden ? hide() : resume())
    document.addEventListener('visibilitychange', change)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', resume)
    if (document.hidden) hide()
    else void check()
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', change)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', resume)
    }
  }, [expire, expired, attempt])
  useEffect(() => {
    if (!unavailable || checking) return
    function reconnect() {
      if (!document.hidden && navigator.onLine) retry()
    }
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', reconnect)
    return () => {
      window.removeEventListener('online', reconnect)
      document.removeEventListener('visibilitychange', reconnect)
    }
  }, [checking, unavailable, retry])
  return { session, checking, unavailable, expire, retry, sessionExpired: expired && authenticated }
}
