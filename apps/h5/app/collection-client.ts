import type createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'

export type CardAction = 'save' | 'discard'
export type Decision = components['schemas']['CardDecision']
export type Receipt = NonNullable<components['schemas']['CollectionReceipt']>

// The tab stores only operation and card ids until the server confirms a result.
// A refresh can read the receipt but cannot initiate a save or discard.
export function collectionClient(
  api: ReturnType<typeof createFetch<paths>>,
  header: { 'x-player-id': string },
  instanceId: string,
  scope: string,
  signal: () => AbortSignal,
) {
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
    } catch {
      /* Only server-verified results can be displayed. */
    }
    sessionStorage.removeItem(key)
  }
  function clear(id: string) {
    if (pending()?.id === id) {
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
    const previous = pending()
    if (previous?.id === id) {
      const state = await check(previous)
      if (state.status !== 'pending') return state
    }
    const requestId =
      previous?.id === id && (previous.action ?? 'save') === action
        ? previous.requestId
        : crypto.randomUUID()
    latest = { id, requestId, action }
    try {
      sessionStorage.setItem(key, JSON.stringify(latest))
    } catch {
      // A full tab store still allows confirmation and retry in the current view.
    }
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
      if (['unauthorized', 'forbidden'].includes((error as { code?: string })?.code ?? '')) throw error
      const state = await check({ id, requestId })
      if (state.status === 'pending') throw error
      return state
    }
  }
  async function art(id: string) {
    const { data, error } = await api.GET('/v1/player/cards/{id}/illustration', {
      params: { header, path: { id } },
      signal: signal(),
      parseAs: 'blob',
    })
    if (error) throw error
    return data
  }
  async function atDeadline(id: string) {
    const prior = pending()
    return check(prior?.id === id ? prior : { id, requestId: crypto.randomUUID() })
  }
  return { decide, recover, clear, art, atDeadline }
}
