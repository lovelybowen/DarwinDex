// Share one release point across every request blocked by the same test step.
export async function whileHeld<T>(step: (release: Promise<void>) => Promise<T>) {
  let resume!: () => void
  const release = new Promise<void>((resolve) => {
    resume = resolve
  })
  try {
    return await step(release)
  } finally {
    resume()
  }
}

// In a serial Node test, hold the first matching upstream reply after the
// database read/commit. Nested requests from the other actor pass through.
export async function beforeReply<T>(
  path: string,
  request: () => Promise<T>,
  intervene: () => Promise<void>,
) {
  const original = globalThis.fetch
  let reached!: () => void
  const paused = new Promise<void>((resolve) => {
    reached = resolve
  })
  let pending: Promise<T> | undefined
  try {
    await whileHeld(async (release) => {
      const intercept: typeof fetch = async (...args) => {
        const response = await original(...args)
        if (globalThis.fetch === intercept && response.url && new URL(response.url).pathname === path) {
          globalThis.fetch = original
          reached()
          await release
        }
        return response
      }
      globalThis.fetch = intercept
      pending = request()
      await Promise.race([
        paused,
        pending.then(() => {
          throw new Error('Request completed without reaching ' + path)
        }),
      ])
      await intervene()
    })
  } finally {
    globalThis.fetch = original
    // Drain the original operation even when the second actor fails.
    await pending?.catch(() => {})
  }
  return pending!
}
