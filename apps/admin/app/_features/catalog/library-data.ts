import type { components } from '@darwindex/contracts/admin'
import { useState, useEffect } from 'react'
import { api } from '../auth'
import type { Review, Category } from './editing'
export type Entry = components['schemas']['LibraryEntry'] & { review?: Review }
export type Work = { id: string; row: components['schemas']['BatchRow'] }
export function useLibrary() {
  const [latest, track] = useState<string>()
  const [work, setWork] = useState<Work[]>([])
  const [duplicates, skip] = useState<Work[]>([])
  const [entries, set] = useState<Entry[]>()
  const [categories, save] = useState<Category[]>([])
  const [error, fail] = useState(false)
  const [revision, bump] = useState(0)
  const refresh = () => bump((n) => n + 1)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const [lib, cats, jobs] = await Promise.all([
          api.GET('/v1/admin/library', { signal }),
          api.GET('/v1/admin/categories', { signal }),
          api.GET('/v1/admin/batches', { signal }),
        ])
        if (!lib.data || !cats.data || !jobs.data) throw Error()
        const rows: Entry[] = lib.data
        const pending = rows.filter((e) => e.pending && !e.running)
        for (let i = 0; i < pending.length; i += 4) {
          await Promise.all(
            pending.slice(i, i + 4).map(async (e) => {
              const { data } = await api.GET('/v1/admin/drafts/{id}/quality', {
                params: { path: { id: e.record.speciesId } },
                signal,
              })
              if (!data) throw Error()
              if (data.version === e.version && data.assets === e.assets) e.review = data
            }),
          )
        }
        if (signal.aborted) return
        const active = jobs.data.batches.filter((b) => b.id === latest || b.total > b.skipped + b.ready)
        const outstanding: Work[] = [],
          repeated: Work[] = []
        for (const b of active) {
          const { data } = await api.GET('/v1/admin/batches/{id}', {
            params: { path: { id: b.id } },
            signal,
          })
          if (!data) throw Error()
          for (const row of data.rows) {
            if (row.state === 'duplicate') {
              if (b.id === latest) repeated.push({ id: b.id, row })
            } else if (row.state !== 'ready' && !row.superseded) outstanding.push({ id: b.id, row })
          }
        }
        if (signal.aborted) return
        setWork(outstanding)
        skip(repeated)
        const running = jobs.data.batches.some((b) => b.running)
        save(cats.data.categories)
        set(rows)
        fail(false)
        if (running || rows.some((e) => e.running || (e.pending && !e.review)))
          timer = setTimeout(load, 3000)
      } catch {
        if (!signal.aborted) fail(true)
      }
    }
    void load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [revision, latest])
  return { entries, categories, error, refresh, work, duplicates, track }
}
