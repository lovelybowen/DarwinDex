import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'

export type ProfileData = components['schemas']['PlayerProfile']
type Section = 'cards' | 'rare'
export type Identity = { playerId: string; signIn: () => void }

const profileChannel = (playerId: string) => 'profile.' + playerId
export function announceProfileChange(playerId: string) {
  const key = profileChannel(playerId)
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel(key)
    channel.postMessage('changed')
    channel.close()
  } else {
    try {
      localStorage.setItem(key, 'changed')
      localStorage.removeItem(key)
    } catch {
      /* Foreground refresh is still available. */
    }
  }
}

export function useProfile(
  { playerId, signIn }: Identity,
  { section, initial = true }: { section?: Section; initial?: boolean } = {},
) {
  const [data, setData] = useState<ProfileData>()
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [after, more] = useState<string>()
  const depth = useRef(1)
  const request = useRef<AbortController | null>(null)
  const reload = () => {
    more(undefined)
    refresh((n) => n + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    let timer: number | undefined
    async function fetchPage(cursor?: string) {
      const { data: next, error } = await api.GET('/v1/player/profile', {
        params: { header: { 'x-player-id': playerId }, query: { section, after: cursor } },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'forbidden' || error?.code === 'unauthorized') return signIn()
      if (!next) throw new Error('No profile')
      return next
    }
    async function read() {
      const next = await fetchPage(after)
      if (!next || signal.aborted) return
      if (after && !next.restart) {
        depth.current++
        setData((previous) => (previous ? { ...next, cards: [...previous.cards, ...next.cards] } : next))
      } else {
        let pages = 1
        let fresh = next
        while (fresh.next && !fresh.restart && pages < depth.current) {
          const page = await fetchPage(fresh.next)
          if (!page || signal.aborted) return
          fresh = page.restart ? page : { ...page, cards: [...fresh.cards, ...page.cards] }
          pages++
        }
        depth.current = fresh.restart ? 1 : pages
        setData(fresh)
      }
      setFailed(false)
    }
    function update() {
      setLoadingMore(!!after)
      setFailed(false)
      void read()
        .catch(() => {
          if (!signal.aborted) setFailed(true)
        })
        .finally(() => {
          if (signal.aborted) return
          setLoadingMore(false)
          timer = window.setTimeout(reload, 60000)
        })
    }
    if (initial || revision || after) update()
    else timer = window.setTimeout(reload, 60000)
    const key = profileChannel(playerId)
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(key) : null
    if (channel) channel.onmessage = reload
    const changed = (event: StorageEvent) => {
      if (event.key === key && event.newValue) reload()
    }
    window.addEventListener('storage', changed)
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      channel?.close()
      clearTimeout(timer)
      window.removeEventListener('storage', changed)
      window.removeEventListener('online', reload)
    }
  }, [playerId, signIn, section, after, revision, initial])

  function changed(saved: ProfileData) {
    request.current?.abort()
    setData(saved)
    announceProfileChange(playerId)
    reload()
  }
  return { data, failed, reload, more, changed, loadingMore, retry: () => refresh((n) => n + 1) }
}
