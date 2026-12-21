import { useEffect, useRef, useState } from 'react'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/admin'

export const api = createFetch<paths>({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  credentials: 'include',
  cache: 'no-store',
})
type Session = components['schemas']['AdminSession']
type View =
  'hidden' | 'leaving' | 'checking' | 'login' | 'revoked' | 'offline' | 'logoutFailed' | Session
const path = '/v1/admin/session'

export function useAdminSession() {
  const [view, setView] = useState<View>('checking')
  const [account, setAccount] = useState<string>()
  const channel = useRef<BroadcastChannel | null>(null)
  const active = typeof view === 'object'
  const expires = useRef(0)
  const suspended = useRef(false)
  const generation = useRef(0)
  const [revision, setRevision] = useState(0)

  // Invalidate in-flight replies synchronously, even when React batches a hide/show pair.
  function invalidate() {
    setRevision(++generation.current)
  }
  function recheck() {
    invalidate()
    setView(document.hidden || suspended.current ? 'hidden' : 'checking')
  }

  useEffect(() => {
    const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('admin-session') : null
    channel.current = tabs
    if (tabs)
      tabs.onmessage = () => {
        expires.current = 0
        recheck()
      }
    const hide = () => {
      suspended.current = true
      invalidate()
      setView((current) => (typeof current === 'object' || current === 'checking' ? 'hidden' : current))
    }
    const show = () => {
      if (document.hidden) return
      suspended.current = false
      setView((current) => (current === 'hidden' ? 'checking' : current))
    }
    if (document.hidden) hide()
    const change = () => (document.hidden ? hide() : show())
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    document.addEventListener('visibilitychange', change)
    return () => {
      tabs?.close()
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
      document.removeEventListener('visibilitychange', change)
    }
  }, [])

  const checking = view === 'checking'
  useEffect(() => {
    if (!checking && !active) return
    let stopped = false
    const stale = () =>
      stopped || suspended.current || document.hidden || revision !== generation.current
    let pending = false
    let activity = false
    async function check() {
      if (pending || stale()) return
      pending = true
      const signal = AbortSignal.timeout(5000)
      try {
        const touch = activity
        activity = false
        const { data, response } = await (touch ? api.POST(path, { signal }) : api.GET(path, { signal }))
        if (stale()) return
        if (data) {
          expires.current = Date.parse(data.expiresAt)
          setAccount(data.email + '/' + data.absoluteExpiresAt)
          setView(data)
        } else if (response.status === 401 || response.status === 403) {
          setAccount(undefined)
          setView(expires.current > Date.now() ? 'revoked' : 'login')
          expires.current = 0
        } else setView('offline')
      } catch {
        if (!stale()) setView('offline')
      } finally {
        pending = false
      }
    }
    if (checking) void check()
    const timer = window.setInterval(check, 2000)
    const interact = () => {
      activity = true
    }
    const offline = () => {
      invalidate()
      setView('offline')
    }
    window.addEventListener('keydown', interact)
    window.addEventListener('pointerdown', interact)
    window.addEventListener('offline', offline)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('keydown', interact)
      window.removeEventListener('pointerdown', interact)
      window.removeEventListener('offline', offline)
    }
  }, [active, checking, revision])
  function entered(session: Session) {
    // Only a fresh foreground read may render private data, never the login reply.
    expires.current = Date.parse(session.expiresAt)
    recheck()
    channel.current?.postMessage('changed')
  }
  async function logout() {
    invalidate()
    setAccount(undefined)
    setView('leaving')
    expires.current = 0
    try {
      const { response } = await api.DELETE(path, { signal: AbortSignal.timeout(5000) })
      if (!response.ok) throw new Error()
      setView('login')
      channel.current?.postMessage('changed')
    } catch {
      setView('logoutFailed')
    }
  }
  return {
    view,
    account,
    entered,
    recheck: () => {
      if (revision === generation.current) recheck()
    },
    logout,
    returnToLogin: () => setView('login'),
    retry: view === 'logoutFailed' ? logout : () => setView('checking'),
  }
}
