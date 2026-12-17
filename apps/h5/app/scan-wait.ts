// Only a timing hint. A matching server receipt is required to restore a photo.
export const estimate = { queued: 12, identifying: 38, guide: 78, closed: 83 } as const
type ScanWait = { startedAt: number; progress: number }
const stores = ['localStorage', 'sessionStorage'] as const

export function recallWait(key: string, fallback: number): ScanWait {
  const timing: ScanWait = { startedAt: fallback, progress: estimate.queued }
  if (!key) return timing
  for (const store of stores) {
    try {
      const stored = JSON.parse(window[store].getItem(key) ?? 'null')
      if (
        Number.isFinite(stored?.startedAt) &&
        stored.startedAt > 0 &&
        Object.values(estimate).includes(stored.progress)
      ) {
        timing.startedAt = Math.min(timing.startedAt, stored.startedAt)
        timing.progress = Math.max(timing.progress, stored.progress)
      }
    } catch {
      // Another store or the original receipt can still provide a lower bound.
    }
  }
  return timing
}

export function rememberWait(key: string, timing: ScanWait) {
  if (!key) return
  const prior = recallWait(key, timing.startedAt)
  for (const store of stores) {
    try {
      window[store].setItem(
        key,
        JSON.stringify({
          startedAt: prior.startedAt,
          progress: Math.max(timing.progress, prior.progress),
        }),
      )
      return
    } catch {
      // A full local store need not prevent recovery in this tab.
    }
  }
}

export function forgetWait(key: string) {
  if (!key) return
  for (const store of stores) {
    try {
      window[store].removeItem(key)
    } catch {
      // A random submission id is never reused for another scan.
    }
  }
}
