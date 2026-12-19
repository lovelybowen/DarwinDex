import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'

export type Publication = components['schemas']['Publication'] & { target?: number }
export type Releases = components['schemas']['Releases']
type Availability = Releases['availability'][number]
type Confirmation =
  | { kind: 'availability'; species: Availability; requestId: string }
  | { kind: 'rollback'; record: Publication }
type Screen =
  | { kind: 'select' | 'history' }
  | { kind: 'detail' | 'confirm' | 'result'; record: Publication }
  | { kind: 'unknown'; id: string; record?: Publication }

const pending = 'catalog-release'
export function usePublication(history: boolean, initial: string | undefined, recheck: () => void) {
  const [screen, show] = useState<Screen>({ kind: history ? 'history' : 'select' })
  const rollbackTrigger = useRef<HTMLButtonElement>(null)
  const [confirmation, ask] = useState<Confirmation>()
  const [catalog, setCatalog] = useState<Releases>()
  const [selected, choose] = useState<string[]>(initial ? [initial] : [])
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  function go(next: Screen) {
    ask(undefined)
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
    if (sessionStorage.getItem(pending)?.split(':')[0] === record.id) sessionStorage.removeItem(pending)
    if (record.target != null && record.status === 'preview') {
      show((current) => (current.kind === 'detail' ? current : { kind: 'history' }))
      ask({ kind: 'rollback', record })
      return
    }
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
    if (!data || 'rows' in data) return denied(response.status)
    const target = sessionStorage.getItem(pending)?.split(':')[1]
    display(target ? { ...data, target: Number(target) } : data)
  }
  async function refresh(next: 'history' | 'select', signal: AbortSignal) {
    const { data, response } = await api.GET('/v1/admin/releases', { signal })
    if (!data) return denied(response.status)
    setCatalog(data)
    choose((ids) => ids.filter((id) => data.drafts.some((row) => row.id === id)))
    const id = sessionStorage.getItem(pending)?.split(':')[0]
    if (id) {
      go({ kind: 'unknown', id })
      await lookup(id, signal)
    } else go({ kind: next })
  }
  function load(next: 'history' | 'select') {
    void request((signal) => refresh(next, signal))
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
  function rollback(target: number, trigger: HTMLButtonElement) {
    rollbackTrigger.current = trigger
    if (!catalog) return
    void request(async (signal) => {
      const { data, response } = await api.POST('/v1/admin/rollback-previews', {
        body: { base: catalog.active, target },
        signal,
      })
      if (!data) return denied(response.status)
      display({ ...data, target })
    })
  }
  function change(species: Availability, requestId: string) {
    if (!catalog) return
    void request(async (signal) => {
      const path = species.paused ? '/v1/admin/species/{id}/resume' : '/v1/admin/species/{id}/pause'
      const { data, response } = await api.POST(path, {
        params: { path: { id: species.id } },
        body: { base: catalog.active, revision: species.revision, requestId, confirmed: true },
        signal,
      })
      if (!data && ![404, 409].includes(response.status)) return denied(response.status)
      await refresh('history', signal)
      if (!data) fail(true)
    })
  }
  function publish(record: Publication) {
    const { id, base, selection } = record
    void request(async (signal) => {
      sessionStorage.setItem(pending, record.target ? id + ':' + record.target : id)
      const { data, response } =
        record.target != null
          ? await api.POST('/v1/admin/rollbacks', {
              body: { id, base, target: record.target, confirmed: true },
              signal,
            })
          : await api.POST('/v1/admin/releases', {
              body: { id, base, selection, confirmed: true },
              signal,
            })
      if (!data) return denied(response.status)
      display({ ...data, target: record.target })
    }, record)
  }
  function detail(id: string) {
    void request(async (signal) => {
      const { data, response } = await api.GET('/v1/admin/releases/{id}', {
        params: { path: { id } },
        signal,
      })
      if (!data) return denied(response.status)
      go({
        kind: 'detail',
        record: { ...data, target: catalog?.history.find((row) => row.id === id)?.target ?? undefined },
      })
    })
  }
  return {
    catalog,
    screen,
    confirmation,
    availability: (species: Availability) =>
      ask({ kind: 'availability', species, requestId: crypto.randomUUID() }),
    rollback,
    dismiss: () => {
      if (!busy) {
        if (confirmation?.kind === 'rollback')
          requestAnimationFrame(() => rollbackTrigger.current?.focus())
        ask(undefined)
        fail(false)
      }
    },
    change,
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
