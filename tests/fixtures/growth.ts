import type { components } from '@darwindex/contracts/player'

export const summary: components['schemas']['GrowthSummary'] = {
  today: { scans: 5, used: 5, returned: 0, xp: 190, discoveries: 3, cards: 4, thumbnails: [] },
  joinedOn: '2026-12-10',
  serverTime: '2026-12-15T10:00:00Z',
  resetAt: '2026-12-16T00:00:00Z',
  nextDeadline: null,
  dailyRemaining: 0,
  extraRemaining: 0,
  allowance: 5,
  unread: true,
  level: 2,
  totalXp: 190,
  progress: 90,
  nextLevelXp: 200,
  streak: 4,
  longest: 9,
  species: 3,
  rare: 0,
  cards: 4,
  rewards: { common: 10, uncommon: 20, rare: 40, epic: 80, legendary: 150, first: 50 },
  days: Array.from({ length: 7 }, (_, i) => ({
    date: '2026-12-' + String(9 + i).padStart(2, '0'),
    explored: i >= 3,
  })),
}

export const defaultProfile: components['schemas']['PlayerProfile'] = {
  nickname: 'Scout',
  avatar: { official: 'fox' },
  cards: [],
  total: 0,
  next: null,
  restart: false,
}

export const balance: components['schemas']['ScanBalance'] = {
  serverTime: summary.serverTime,
  resetAt: summary.resetAt,
  allowance: summary.allowance,
  dailyRemaining: summary.dailyRemaining,
  extraRemaining: summary.extraRemaining,
  remaining: 0,
  used: 5,
  restriction: 'exhausted',
}
