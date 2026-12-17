import { useCallback, useEffect, useRef, useState } from 'react'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'

export const api = createFetch<paths>({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  credentials: 'include',
  cache: 'no-store',
})

type Session = components['schemas']['PlayerSession']
const eventName = 'player-session'

// Keep recovery hints across reloads of the same account, never across a sign-out.
// The random browser instance in IndexedDB and language preference are not player data.
function discardSubmissions(keep?: string) {
  let storage: Storage
  try {
    storage = sessionStorage
  } catch {
    return // Storage may be unavailable in private browsing.
  }
  for (const key of Object.keys(storage)) {
    if (key.startsWith('submission.') && (!keep || !key.startsWith('submission.' + keep + '.')))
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

  function changed() {
    reset()
    if (events.current) events.current.postMessage('changed')
    else localStorage.setItem(eventName, crypto.randomUUID())
  }
  return { revision, beginMutation, changed }
}

export function usePlayerSession() {
  const [session, setSession] = useState<Session>()
  const [expired, setExpired] = useState(false)
  const [checking, setChecking] = useState(true)
  const [unavailable, setUnavailable] = useState(false)

  const expire = useCallback(() => {
    discardSubmissions()
    setSession(undefined)
    setExpired(true)
    setChecking(false)
  }, [])

  useEffect(() => {
    if (expired) return
    let controller: AbortController | undefined
    let timer: number | undefined
    let privateView = true
    let suspended = false

    function cancel() {
      controller?.abort()
      clearTimeout(timer)
    }
    function hide() {
      suspended = true
      if (!privateView) return // Keep the email challenge while the player checks their inbox.
      cancel()
      setSession(undefined)
      setChecking(true)
    }
    function resume() {
      if (document.hidden || !suspended) return
      suspended = false
      if (privateView) void check()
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
        const { data, response } = await api.GET('/v1/player/session', {
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        })
        if (signal.aborted) return
        if (!data) {
          privateView = false
          if (response.status === 401 || response.status === 403) expire()
          else setUnavailable(true)
          return
        }
        if (Date.parse(data.expiresAt) <= Date.now()) return expire()
        discardSubmissions(data.player.id)
        setSession(data)
        deadline(Date.parse(data.expiresAt))
      } catch {
        if (!signal.aborted) {
          privateView = false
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
  }, [expire, expired])
  return { session, checking, unavailable, expire }
}
