import { useEffect, useLayoutEffect } from 'react'

type Translate = (en: string, zh: string) => string

export function confirmDiscard(t: Translate) {
  return window.confirm(t('Discard unsaved changes?', '确定放弃未保存的修改吗？'))
}

// Several panels may have edits. Ask once for the whole page on navigation.
const guards = new Set<{ url: URL; index?: number; t: Translate }>()

export function canLeave() {
  const active = guards.values().next().value
  return !active || confirmDiscard(active.t)
}

function entryIndex() {
  const { navigation } = window as Window & { navigation?: { currentEntry?: { index: number } } }
  return navigation?.currentEntry?.index
}

// Register before the router's popstate handler can unmount the dirty form.
export function useHistoryGuard() {
  useLayoutEffect(() => {
    function check(event: PopStateEvent) {
      const active = guards.values().next().value
      if (!active || active.url.pathname === window.location.pathname || canLeave()) return
      event.stopImmediatePropagation()
      const index = entryIndex()
      if (index !== undefined && active.index !== undefined && index !== active.index) {
        window.history.go(active.index - index)
      } else {
        window.history.pushState(null, '', active.url)
      }
    }
    window.addEventListener('popstate', check, true)
    return () => window.removeEventListener('popstate', check, true)
  }, [])
}

export function useLeaveGuard(dirty: boolean, t: Translate) {
  useEffect(() => {
    if (!dirty) return
    const guard = { url: new URL(window.location.href), index: entryIndex(), t }
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', unload)
    guards.add(guard)
    return () => {
      window.removeEventListener('beforeunload', unload)
      guards.delete(guard)
    }
  })
  return () => !dirty || confirmDiscard(t)
}
