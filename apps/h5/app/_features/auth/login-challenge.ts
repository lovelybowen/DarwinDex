import { useCallback, useEffect, useState } from 'react'

export type Challenge = { email: string; id: string; resendAt: number; expiresAt: number }
const key = 'player.login-challenge'

export function saveChallenge(value?: Challenge) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch {
    // Storage is optional. The current form still works in memory.
  }
}

export function readChallenge(): Challenge | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (
      typeof value?.email === 'string' &&
      value.email.includes('@') &&
      value.email.length <= 254 &&
      typeof value.id === 'string' &&
      value.id &&
      Number.isFinite(value.resendAt) &&
      Number.isFinite(value.expiresAt) &&
      Math.max(value.resendAt, value.expiresAt) > Date.now()
    )
      return { email: value.email, id: value.id, resendAt: value.resendAt, expiresAt: value.expiresAt }
  } catch {
    // Discard malformed or inaccessible tab state.
  }
  saveChallenge()
}

export function useChallengeClock(challenge?: Challenge) {
  const [now, setNow] = useState(0)
  const refresh = useCallback(() => setNow(Date.now()), [])
  useEffect(() => {
    if (!challenge) return
    const { resendAt, expiresAt } = challenge
    let timer: number
    function tick() {
      clearTimeout(timer)
      const time = Date.now()
      setNow(time)
      // After the countdown only the expiry deadline needs a render.
      const delay = resendAt > time ? Math.min(1000, resendAt - time) : expiresAt - time
      if (delay > 0) timer = window.setTimeout(tick, delay)
      else saveChallenge()
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [challenge])
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.resendAt - now) / 1000)) : 0
  const countdown = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
  return { now, refresh, remaining, countdown }
}
