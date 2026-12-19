import type { components } from '@darwindex/contracts/player'

type ScannerState = components['schemas']['ScannerState']

export const mock = { tag: '@mock' }
export const player = {
  id: 'one',
  nickname: 'Scout',
  email: 'one@example.test',
  avatar: 'fox',
  timeZone: 'UTC',
}

export function scannerState(changes: Partial<ScannerState>): ScannerState {
  const state = {
    allowance: 5,
    dailyRemaining: 5,
    extraRemaining: 0,
    used: 0,
    active: null,
    restriction: null,
    serverTime: new Date().toISOString(),
    resetAt: new Date(Date.now() + 600000).toISOString(),
    ...changes,
  }
  return { ...state, remaining: state.dailyRemaining + state.extraRemaining }
}
