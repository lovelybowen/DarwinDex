import { useCallback, useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'
import { filterCount, type Filters } from './filters'

type Page = components['schemas']['DexPage']
export type Entry = Page['entries'][number]

export function useDex(playerId: string, signIn: () => void, collected: boolean, paused: boolean) {
  const [page, setPage] = useState<Page>()
  const [failed, setFailed] = useState(false)
  const [filters, setFilters] = useState<Filters>(collected ? { collection: 'collected' } : {})
  const depth = useRef(1)
  const filtered = filterCount(filters) > 0
  const updateUnread = useCallback(
    (unread: boolean) => setPage((current) => current && { ...current, unread }),
    [],
  )
  const apply = useCallback((next: Filters) => {
    setFilters(next)
    depth.current = 1
    setPage(undefined)
    setAfter(undefined)
  }, [])
  const [loadingMore, setLoadingMore] = useState(false)
  const [after, setAfter] = useState<string>()
  const [revision, refresh] = useState(0)
  const reload = () => {
    setAfter(undefined)
    refresh((n) => n + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function fetchPage(cursor?: string) {
      const { data, error } = await api.GET('/v1/player/dex', {
        params: {
          header: { 'x-player-id': playerId },
          query: { ...(!paused ? filters : {}), after: cursor, section: paused ? 'paused' : 'open' },
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) throw new Error('Dex unavailable')
      return data
    }
    async function read() {
      setLoadingMore(!!after)
      setFailed(false)
      const data = await fetchPage(after)
      if (!data || signal.aborted) return
      if (after && !data.restart) {
        depth.current++
        setPage((previous) =>
          previous ? { ...data, entries: [...previous.entries, ...data.entries] } : data,
        )
        return
      }
      // Refresh all loaded pages together. An invalid cursor replaces the old
      // result, never joining entries across two catalog revisions.
      let pages = 1
      let fresh = data
      while (!fresh.restart && fresh.next && pages < depth.current) {
        const next = await fetchPage(fresh.next)
        if (!next || signal.aborted) return
        if (next.restart) {
          fresh = next
          pages = 1
          break
        }
        fresh = { ...next, entries: [...fresh.entries, ...next.entries] }
        pages++
      }
      depth.current = pages
      setPage(fresh)
    }
    void read()
      .catch(() => {
        if (!signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!signal.aborted) setLoadingMore(false)
      })
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    if (channel)
      channel.onmessage = (event) => {
        if (event.data?.deleted) setPage(undefined)
        reload()
      }
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      channel?.close()
      window.removeEventListener('online', reload)
    }
  }, [playerId, after, revision, signIn, paused, filters])
  // A slow page fetch cannot cancel the refresh for a card coming due.
  useEffect(() => {
    if (!page?.serverTime) return
    const timer = window.setTimeout(
      reload,
      page.nextDeadline
        ? Math.min(60000, Math.max(1000, Date.parse(page.nextDeadline) - Date.parse(page.serverTime)))
        : 60000,
    )
    return () => clearTimeout(timer)
  }, [page])
  return {
    page,
    failed,
    filters,
    filtered,
    apply,
    reload,
    updateUnread,
    loadingMore,
    failedMore: failed && !!after,
    retryMore: () => refresh((n) => n + 1),
    more: setAfter,
  }
}
