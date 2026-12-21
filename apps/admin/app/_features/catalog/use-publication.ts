import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import type { Editing, Review } from './editing'

export type Publication = components['schemas']['Publication']
type Releases = components['schemas']['Releases']
type Availability = Releases['availability'][number]

export function useAvailability(reload: () => void) {
  const [catalog, setCatalog] = useState<Releases>()
  const [confirmation, ask] = useState<{ species: Availability; requestId: string }>()
  const [error, fail] = useState(false)
  async function refresh() {
    try {
      const { data } = await api.GET('/v1/admin/releases', { signal: AbortSignal.timeout(15000) })
      setCatalog(data)
      fail(!data)
    } catch {
      setCatalog(undefined)
      fail(true)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  function change(species: Availability, requestId: string, editing: Editing) {
    if (!catalog) return
    void editing.request(async (signal) => {
      const path = species.paused ? '/v1/admin/species/{id}/resume' : '/v1/admin/species/{id}/pause'
      const { data, response } = await api.POST(path, {
        params: { path: { id: species.id } },
        body: { base: catalog.active, revision: species.revision, confirmed: true, requestId },
        signal,
      })
      if (!data && ![404, 409].includes(response.status)) return editing.failed(response.status)
      await refresh()
      ask(undefined)
      reload()
      if (!data) editing.failed(response.status)
    })
  }
  return {
    catalog,
    error,
    refresh,
    confirmation,
    change,
    select: (species: Availability) => ask({ species, requestId: crypto.randomUUID() }),
    dismiss: () => ask(undefined),
  }
}

type Stage = 'idle' | 'approved' | 'loading' | 'unknown' | 'stale' | Publication

export function usePublication(id: string, initial: Review, review: Review, editing: Editing) {
  const [stage, set] = useState<Stage>('idle')
  const key = 'catalog-release:' + id + ':' + review.revision
  const approved = review.current && review.decision?.outcome === 'approve' && !review.blockers.length
  const revision = review.revision

  function receive(value: Publication, operation?: string) {
    if (
      value.selection.length !== 1 ||
      value.selection[0]?.id !== id ||
      value.selection[0].revision !== revision ||
      (operation && value.id !== operation)
    ) {
      set('stale')
      return
    }
    if (operation) sessionStorage.removeItem(key)
    set({ ...value, manifest: value.manifest?.filter((row) => row.id === id) ?? null })
  }

  function prepare(auto = true) {
    set('loading')
    void editing.request(async (signal) => {
      try {
        const { data, response } = await api.GET('/v1/admin/releases', { signal })
        if (!data) {
          set('approved')
          return editing.failed(response.status)
        }
        if (!data.drafts.some((d) => d.id === id && d.revision === revision)) {
          set(auto ? 'stale' : 'idle')
          return
        }
        if (!auto) {
          set('approved')
          return
        }
        const preview = await api.POST('/v1/admin/release-previews', {
          body: { base: data.active, selection: [{ id, revision }] },
          signal,
        })
        if (!preview.data) {
          set('approved')
          return editing.failed(preview.response.status)
        }
        receive(preview.data)
      } catch {
        set('approved')
        editing.failed(503)
      }
    })
  }

  function check(operation: string) {
    void editing.request(async (signal) => {
      const { data, response } = await api.GET('/v1/admin/operations/{id}', {
        params: { path: { id: operation } },
        signal,
      })
      if (response.status === 404) {
        sessionStorage.removeItem(key)
        set('approved')
        return
      }
      if (!data || 'rows' in data) return editing.failed(response.status)
      receive(data, operation)
    })
  }
  useEffect(() => {
    if (!approved) {
      set('idle')
      return
    }
    const operation = sessionStorage.getItem(key)
    if (operation) {
      set('unknown')
      check(operation)
    } else
      prepare(
        review !== initial &&
          !!review.receipt &&
          review.receipt.requestId === review.decision?.requestId,
      )
  }, [approved, revision])

  function publish(ticket: Publication) {
    void editing.request(async (signal) => {
      sessionStorage.setItem(key, ticket.id)
      set('unknown')
      const { data, response } = await api.POST('/v1/admin/releases', {
        body: { id: ticket.id, base: ticket.base, selection: ticket.selection, confirmed: true },
        signal,
      })
      if (!data) return editing.failed(response.status)
      receive(data, ticket.id)
    })
  }
  return {
    stage,
    prepare: () => prepare(),
    publish,
    check: () => {
      const operation = sessionStorage.getItem(key)
      if (operation) check(operation)
    },
    dismiss: () => set('approved'),
  }
}
