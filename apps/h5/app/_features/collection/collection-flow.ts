import { firstPresentation } from '../../_lib/first-presentation'
import {
  collectionClient,
  requiresSignIn,
  type CollectionSession,
  type CardAction,
  type Decision,
  type Receipt,
} from './collection-client'
import type { PendingView } from './pending-card'

type Feedback = { kind: 'celebrate'; id: string; receipt: Receipt; art: Blob }
export type CollectionView = PendingView | Feedback

type Events = {
  active: () => boolean
  restart: (reason: 'discarded' | 'saved' | 'not_found') => void
  signIn: () => void
  announceDiscard: (id: string, phase: 'pending' | 'check') => void
  collected: () => void
  celebrate: (feedback: Feedback) => void
  saved: (receipt: Receipt) => void
}

export function collectionFlow(session: CollectionSession, events: Events) {
  const client = collectionClient(session)
  let submitting = false

  async function apply(
    decision: Decision,
    source: CardAction | 'check' | 'recover',
    illustration?: Blob,
  ) {
    const { id, receipt, status } = decision
    if (source === 'discard') events.announceDiscard(id, 'check')
    if (status === 'discarded') {
      if (source !== 'recover' && !events.active()) return
      client.clear(id)
      if (source !== 'discard') events.announceDiscard(id, 'check')
      if (source !== 'recover') events.restart('discarded')
      return
    }
    if (!events.active()) return
    if (status !== 'collected' || !receipt) {
      if (source === 'save' || source === 'discard') throw new Error('Missing collection receipt')
      return
    }
    const copies = decision.currentCopies ?? receipt.copies
    if (source === 'check' && !decision.original) return copies
    const manualSave = source === 'save' && receipt.method === 'manual'
    if (manualSave) events.collected()
    if (source !== 'discard' && decision.original && receipt.method === 'manual') {
      const firstDiscovery = receipt.firstDiscovery ?? receipt.firstXp > 0
      const celebrate = firstDiscovery || receipt.levelUp
      const art = celebrate ? (illustration ?? (await client.art(id))) : undefined
      if (!events.active()) return
      const first = await firstPresentation('collection.' + id)
      if (!events.active()) return
      if (first && art) {
        client.clear(id)
        events.celebrate({ kind: 'celebrate', id, receipt: { ...receipt, firstDiscovery }, art })
        return
      }
      if (first) events.saved(receipt)
    }
    client.clear(id)
    if (manualSave) events.restart('saved')
    else return copies
  }

  function pending(view: Omit<PendingView, 'resolve'>): PendingView {
    const { id } = view.card
    async function resolve(action: CardAction | 'check') {
      const writing = action !== 'check'
      if (writing && (submitting || !events.active())) return
      if (writing) submitting = true
      if (action === 'discard') events.announceDiscard(id, 'pending')
      try {
        const decision = writing ? await client.decide(id, action) : await client.lookup(id)
        return await apply(decision, action, view.art)
      } catch (error) {
        if (action === 'discard' && !session.lifetime.aborted) events.announceDiscard(id, 'check')
        if (requiresSignIn(error)) return events.signIn()
        if (writing) throw error
        if ((error as { code?: string })?.code === 'not_found') events.restart('not_found')
      } finally {
        if (writing) submitting = false
      }
    }
    return { ...view, resolve }
  }

  return {
    pending,
    get submitting() {
      return submitting
    },
    async recover() {
      const decision = await client.recover()
      if (decision) await apply(decision, 'recover')
    },
    async settled(id: string) {
      const decision = await client.lookup(id)
      return decision.status !== 'pending'
    },
  }
}
