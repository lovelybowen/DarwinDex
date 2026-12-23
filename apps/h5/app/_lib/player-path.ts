export const paths = {
  login: '/login',
  'verify-email': '/login/verify-email',
  scanner: '/scanner',
  dex: '/dex',
  collected: '/dex/collected',
  paused: '/dex/paused',
  profile: '/profile',
  account: '/profile/account',
  'verify-deletion': '/profile/account/verify-deletion',
  'account-avatar': '/profile/account/avatar',
  avatar: '/profile/avatar',
  about: '/profile/about',
  rare: '/profile/rare',
  today: '/profile/today',
  streak: '/profile/streak',
} as const

export type PlayerPage = keyof typeof paths
const pages = new Map<string, PlayerPage>(
  (Object.keys(paths) as PlayerPage[]).map((page) => [paths[page], page]),
)
const lists: PlayerPage[] = ['dex', 'collected', 'paused', 'rare']
type Route = { page: PlayerPage; card?: { speciesId: string; id: string } }

export function playerRoute(path: string): Route | undefined {
  const page = pages.get(path)
  if (page) return { page }
  const match = /^(.+)\/([a-zA-Z0-9_-]{1,80})\/cards\/([a-zA-Z0-9_-]{1,80})$/.exec(path)
  if (!match) return
  const source = pages.get(match[1]!)
  if (source && lists.includes(source))
    return { page: source, card: { speciesId: match[2]!, id: match[3]! } }
}

export function cardPath(path: string, species: string, card: string) {
  const source = playerRoute(path)?.page
  if (!source || !lists.includes(source)) return
  return paths[source] + '/' + encodeURIComponent(species) + '/cards/' + encodeURIComponent(card)
}
