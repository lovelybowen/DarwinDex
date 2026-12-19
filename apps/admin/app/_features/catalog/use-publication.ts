import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'

export type Publication = components['schemas']['Publication']
export type Releases = components['schemas']['Releases']
type Screen =
  | { kind: 'select' | 'history' }
  | { kind: 'detail' | 'confirm' | 'result'; record: Publication }
  | { kind: 'unknown'; id: string; record?: Publication }

const pending = 'catalog-release'
export function usePublication(history: boolean, initial: string | undefined, recheck: () => void) {
  const [screen, show] = useState<Screen>({ kind: history ? 'history' : 'select' })
  const [catalog, setCatalog] = useState<Releases>()
  const [selected, choose] = useState<string[]>(initial ? [initial] : [])
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  function go(next: Screen) {
    show(next)
    window.scrollTo(0, 0)
  }
  async function request(run: (signal: AbortSignal) => Promise<void>, publishing?: Publication) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      await run(AbortSignal.timeout(30000))
    } catch {
      if (publishing) go({ kind: 'unknown', id: publishing.id, record: publishing })
      else fail(true)
    } finally {
      wait(false)
    }
  }
  function denied(status: number) {
    if (status === 401 || status === 403) {
      recheck()
      return
    }
    throw Error('Release unavailable')
  }
  function display(record: Publication) {
    if (sessionStorage.getItem(pending) === record.id) sessionStorage.removeItem(pending)
    go({ kind: record.status === 'preview' ? 'confirm' : 'result', record })
  }
  async function lookup(id: string, signal: AbortSignal) {
    const { data, response } = await api.GET('/v1/admin/operations/{id}', {
      params: { path: { id } },
      signal,
    })
    if (response.status === 404) {
      sessionStorage.removeItem(pending)
      go({ kind: 'select' })
      return
    }
    if (!data) return denied(response.status)
    display(data)
  }
  function load(next: 'history' | 'select') {
    void request(async (signal) => {
      const { data, response } = await api.GET('/v1/admin/releases', { signal })
      if (!data) return denied(response.status)
      setCatalog(data)
      choose((ids) => ids.filter((id) => data.drafts.some((row) => row.id === id)))
      const id = sessionStorage.getItem(pending)
      if (id) {
        go({ kind: 'unknown', id })
        await lookup(id, signal)
      } else go({ kind: next })
    })
  }
  useEffect(() => load(history ? 'history' : 'select'), [])
  function review() {
    if (!catalog) return
    const selection = catalog.drafts
      .filter((d) => selected.includes(d.id))
      .map(({ id, revision }) => ({ id, revision }))
    void request(async (signal) => {
      const { data, response } = await api.POST('/v1/admin/release-previews', {
        body: { base: catalog.active, selection },
        signal,
      })
      if (!data) return denied(response.status)
      display(data)
    })
  }
  function publish(record: Publication) {
    const { id, base, selection } = record
    void request(async (signal) => {
      sessionStorage.setItem(pending, id)
      const { data, response } = await api.POST('/v1/admin/releases', {
        body: { id, base, selection, confirmed: true },
        signal,
      })
      if (!data) return denied(response.status)
      display(data)
    }, record)
  }
  function detail(id: string) {
    void request(async (signal) => {
      const { data, response } = await api.GET('/v1/admin/releases/{id}', {
        params: { path: { id } },
        signal,
      })
      if (!data) return denied(response.status)
      go({ kind: 'detail', record: data })
    })
  }
  return {
    catalog,
    screen,
    busy,
    error,
    load,
    selected,
    choose,
    review,
    publish,
    detail,
    cancel: () => go({ kind: 'select' }),
    check: (id: string) => void request((signal) => lookup(id, signal)),
  }
}
