import { useEffect, useState } from 'react'
import type { components, paths } from '@darwindex/contracts/admin'
import { api } from '../auth'

export type Query = paths['/v1/admin/activity']['get']['parameters']['query']
type Filter = Omit<Query, 'from' | 'until'> & { range: string; start: string; end: string }
const day = 86400000
const date = (time: number) => new Date(time).toISOString().slice(0, 10)
function today(): Filter {
  const now = date(Date.now())
  return { range: '1', start: now, end: now, page: 1 }
}

export function useActivity(recheck: () => void) {
  const [filter, set] = useState(today)
  const [result, show] = useState<components['schemas']['ActivityPage'] | 'failed'>()
  function change(update: Partial<Filter>) {
    show(undefined)
    set((current) => ({ ...current, page: 1, ...update }))
  }
  const { range, start, end, page = 1 } = filter
  const invalid = range === 'custom' && (!start || !end || start > end)
  useEffect(() => {
    if (invalid) return
    let stale = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      const { actor, object, action, result } = filter
      const now = Date.now()
      const tomorrow = Date.parse(date(now)) + day
      const from = new Date(
        range === 'custom'
          ? Date.parse(start)
          : range === '365'
            ? now - 365 * day
            : tomorrow - Number(range) * day,
      ).toISOString()
      const until = new Date(range === 'custom' ? Date.parse(end) + day : tomorrow).toISOString()
      try {
        const { data, response } = await api.GET('/v1/admin/activity', {
          params: { query: { actor, object, action, result, from, until, page } },
          signal: AbortSignal.timeout(10000),
        })
        if (stale) return
        if (response.status === 401 || response.status === 403) return recheck()
        if (!data) return show('failed')
        show(data)
        const oldest = data.items.at(-1)
        if (oldest) {
          const remaining =
            Date.parse(oldest.at) + 365 * day - Date.parse(data.asOf) - (Date.now() - now)
          if (remaining <= 0) show(undefined)
          timer = setTimeout(
            () => {
              if (remaining <= 30000) show(undefined)
              void load()
            },
            Math.min(30000, Math.max(1, remaining)),
          )
        }
      } catch {
        if (!stale) show('failed')
      }
    }
    timer = setTimeout(load, 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [filter, invalid])
  const data = result === 'failed' ? undefined : result
  function reset() {
    show(undefined)
    set(today())
  }
  return { filter, change, invalid, data, failed: result === 'failed', reset }
}
