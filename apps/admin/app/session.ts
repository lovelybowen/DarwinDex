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
  const channel = useRef<BroadcastChannel | null>(null)
  const active = typeof view === 'object'
  const wasActive = useRef(false)

  useEffect(() => {
    const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('admin-session') : null
    channel.current = tabs
    const restore = () => setView(document.hidden ? 'hidden' : 'checking')
    if (tabs) tabs.onmessage = restore
    const hide = () =>
      setView((current) => (typeof current === 'object' || current === 'checking' ? 'hidden' : current))
    const show = () => setView((current) => (current === 'hidden' ? 'checking' : current))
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
    let pending = false
    let activity = false
    async function check() {
      if (pending) return
      pending = true
      const signal = AbortSignal.timeout(5000)
      try {
        const touch = activity
        activity = false
        const { data, response } = await (touch ? api.POST(path, { signal }) : api.GET(path, { signal }))
        if (stopped) return
        if (data) {
          wasActive.current = true
          setView(data)
        } else if (response.status === 401 || response.status === 403) {
          setView(wasActive.current ? 'revoked' : 'login')
          wasActive.current = false
        } else setView('offline')
      } catch {
        if (!stopped) setView('offline')
      } finally {
        pending = false
      }
    }
    if (checking) void check()
    const timer = window.setInterval(check, 2000)
    const interact = () => {
      activity = true
    }
    const offline = () => setView('offline')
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
  }, [active, checking])
  function entered(session: Session) {
    wasActive.current = true
    setView(session)
    channel.current?.postMessage('changed')
  }
  async function logout() {
    setView('leaving')
    wasActive.current = false
    try {
      const { response } = await api.DELETE(path, { signal: AbortSignal.timeout(5000) })
      if (!response.ok) throw new Error()
      setView('login')
      channel.current?.postMessage('changed')
    } catch {
      setView('logoutFailed')
    }
  }
  return { view, setView, entered, logout }
}
