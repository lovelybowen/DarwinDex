import { usePathname } from 'next/navigation'
import { cardPath, paths, playerRoute, type PlayerPage } from './player-path'

export function usePlayerPage() {
  const page = playerRoute(usePathname())?.page
  return page === 'login' ? undefined : page
}

export function useCardLocation() {
  return playerRoute(usePathname())?.card
}

// Native history keeps the mounted player and its in-flight work across screen changes.
function visit(path: string, replace: boolean) {
  if (location.pathname === path && !location.search && !location.hash) return
  if (replace) history.replaceState(null, '', path)
  else history.pushState(null, '', path)
}

export function navigate(page: PlayerPage = 'login', replace = false) {
  visit(paths[page], replace)
}

export function showCard(species: string, card: string, replace = false) {
  const path = cardPath(location.pathname, species, card)
  if (path) visit(path, replace)
}
