import { authApi } from './client'
import type { Challenge } from './login-challenge'

// Serialize cookie writes across tabs for both automatic verification and manual retries.
export function verifyLogin(challenge: Challenge, code: string, agreed: boolean, signal: AbortSignal) {
  const verify = () =>
    authApi.POST('/v1/player/auth/sessions', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      body: {
        email: challenge.email,
        challengeId: challenge.id,
        code,
        agreed,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    })
  return navigator.locks
    ? navigator.locks.request('player-sign-in', { ifAvailable: true }, (lock) =>
        lock ? verify() : undefined,
      )
    : verify()
}
