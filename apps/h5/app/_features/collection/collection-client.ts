import { playerApi as api } from '../auth'
import { readIllustration } from '../cards'
import type { components } from '@darwindex/contracts/player'

export type CardAction = 'save' | 'discard'
export type Decision = components['schemas']['CardDecision']
export type Receipt = NonNullable<components['schemas']['CollectionReceipt']>

export type CollectionSession = {
  header: { 'x-player-id': string }
  instanceId: string
  scope: string
  signal: () => AbortSignal
  lifetime: AbortSignal
}

export function requiresSignIn(error: unknown) {
  const code = (error as { code?: string })?.code
  return code === 'unauthorized' || code === 'forbidden'
}

export function collectionClient({ header, instanceId, scope, signal }: CollectionSession) {
  const key = 'pending-save.' + scope
  type Attempt = { id: string; requestId: string; action?: CardAction }
  let latest: Attempt | undefined
  function pending(): Attempt | undefined {
    if (latest) return latest
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    try {
      const attempt = JSON.parse(raw)
      if (typeof attempt.id === 'string' && typeof attempt.requestId === 'string') return attempt
    } catch {}
    sessionStorage.removeItem(key)
  }
  function attemptFor(id: string) {
    const attempt = pending()
    return attempt?.id === id ? attempt : undefined
  }
  function clear(id: string) {
    if (attemptFor(id)) {
      latest = undefined
      sessionStorage.removeItem(key)
    }
  }
  async function check({ id, requestId }: Attempt) {
    const { data, error } = await api.GET('/v1/player/cards/{id}', {
      params: { header, path: { id }, query: { instanceId, requestId } },
      signal: signal(),
    })
    if (error) {
      if (['conflict', 'not_found', 'invalid_request'].includes(error.code)) clear(id)
      throw error
    }
    if (data.id !== id) throw new Error('Unexpected card receipt')
    return data
  }
  async function recover() {
    const attempt = pending()
    if (attempt) return check(attempt)
  }
  async function decide(id: string, action: CardAction) {
    const previous = attemptFor(id)
    if (previous) {
      const state = await check(previous)
      if (state.status !== 'pending') return state
    }
    const requestId =
      previous && (previous.action ?? 'save') === action ? previous.requestId : crypto.randomUUID()
    latest = { id, requestId, action }
    try {
      sessionStorage.setItem(key, JSON.stringify(latest))
    } catch {}
    try {
      const options = { params: { header, path: { id } }, signal: signal() }
      const body = { instanceId, requestId }
      const { data, error } =
        action === 'save'
          ? await api.POST('/v1/player/cards/{id}/save', { ...options, body })
          : await api.POST('/v1/player/cards/{id}/discard', {
              ...options,
              body: { ...body, confirmed: true },
            })
      if (error) throw error
      if (data.id !== id || data.status === 'pending') throw new Error('Unexpected card decision')
      return data
    } catch (error) {
      if (requiresSignIn(error)) throw error
      const state = await check({ id, requestId })
      if (state.status === 'pending') throw error
      return state
    }
  }
  async function art(id: string) {
    const { data, error } = await readIllustration(header['x-player-id'], id, signal())
    if (error) throw error
    return data
  }
  async function lookup(id: string) {
    return check(attemptFor(id) ?? { id, requestId: crypto.randomUUID() })
  }
  return { decide, recover, clear, art, lookup }
}
