// A browser hint, never an authority for acceptance, charging or expiration.
// The server has to return the matching receipt before we restore its photo.
export type ScanWait = { startedAt: number; progress: number }

const key = (submissionId: string) => 'scan-wait.' + submissionId

export function recallWait(submissionId: string, fallback: number): ScanWait {
  const initial = { startedAt: fallback, progress: 12 }
  if (!submissionId) return initial
  try {
    const stored = JSON.parse(localStorage.getItem(key(submissionId)) ?? 'null')
    if (
      !Number.isFinite(stored?.startedAt) ||
      stored.startedAt <= 0 ||
      ![12, 38, 78, 83].includes(stored.progress)
    )
      return initial
    return { startedAt: Math.min(fallback, stored.startedAt), progress: stored.progress }
  } catch {
    return initial
  }
}

export function rememberWait(submissionId: string, timing: ScanWait) {
  if (!submissionId) return
  try {
    const prior = recallWait(submissionId, timing.startedAt)
    localStorage.setItem(
      key(submissionId),
      JSON.stringify({
        startedAt: prior.startedAt,
        progress: Math.max(timing.progress, prior.progress),
      }),
    )
  } catch {
    // Storage may be restricted. The original receipt still provides a lower bound.
  }
}

export function forgetWait(submissionId: string) {
  if (!submissionId) return
  try {
    localStorage.removeItem(key(submissionId))
  } catch {
    // A random submission id is never reused for another scan.
  }
}
