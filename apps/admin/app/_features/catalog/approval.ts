import type { Decision, Review } from './editing'
import { api } from '../auth'

export function approval(review: Review): Decision {
  return {
    version: review.version,
    assets: review.assets,
    revision: review.revision,
    requestId: crypto.randomUUID(),
    outcome: 'approve',
    streamlined: true,
    warningsAccepted: !!review.warnings?.length,
    reference: review.warnings?.length ? 'Warnings acknowledged' : 'Catalog review',
    samples: {},
    checks: {
      identity: false,
      translations: false,
      scores: false,
      artwork: false,
      similar: false,
      rights: false,
      glyphs: false,
      previews: false,
    },
  }
}

export async function publishBatch(items: { id: string; review: Review }[], signal: AbortSignal) {
  const selection = []
  for (const { id, review } of items) {
    if (review.retest || review.blockers.length || review.warnings?.length) throw Error()
    const { data } = await api.POST('/v1/admin/drafts/{id}/quality', {
      params: { path: { id } },
      body: approval(review),
      signal,
    })
    if (
      !data?.current ||
      data.receipt?.requestId !== data.decision?.requestId ||
      data.decision?.outcome !== 'approve' ||
      data.blockers.length ||
      data.warnings?.length
    )
      throw Error()
    selection.push({ id, revision: data.revision })
  }
  const { data: head } = await api.GET('/v1/admin/releases', { signal })
  if (!head) throw Error()
  const base = head.active
  const { data: ticket } = await api.POST('/v1/admin/release-previews', {
    body: { base, selection },
    signal,
  })
  if (ticket?.status !== 'preview') throw Error()
  sessionStorage.setItem('catalog-bulk-operation', ticket.id)
  const { data } = await api.POST('/v1/admin/releases', {
    body: { base, selection, id: ticket.id, confirmed: true },
    signal,
  })
  if (!data) throw Error()
  sessionStorage.removeItem('catalog-bulk-operation')
  if (data.status !== 'published') throw Error()
}
