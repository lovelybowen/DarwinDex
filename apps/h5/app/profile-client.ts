import { useEffect, useRef, useState } from 'react'
import type { components, paths } from '@darwindex/contracts/player'
import { playerApi as api } from './_features/auth'

export type ProfileData = components['schemas']['PlayerProfile']
export type Change = paths['/v1/player/profile']['patch']['requestBody']['content']['application/json']
type Section = 'cards' | 'rare'
export type Identity = { playerId: string; signIn: () => void }

const profileChannel = (playerId: string) => 'profile.' + playerId
function announce(playerId: string) {
  const key = profileChannel(playerId)
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel(key)
    channel.postMessage('changed')
    channel.close()
  } else {
    try {
      localStorage.setItem(key, 'changed')
      localStorage.removeItem(key)
    } catch {
      /* Foreground refresh is still available. */
    }
  }
}

export function useProfile(
  { playerId, signIn }: Identity,
  { section, initial = true }: { section?: Section; initial?: boolean } = {},
) {
  const [data, setData] = useState<ProfileData>()
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [after, more] = useState<string>()
  const request = useRef<AbortController | null>(null)
  const reload = () => {
    more(undefined)
    refresh((n) => n + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    let timer: number | undefined
    async function read() {
      const { data: next, error } = await api.GET('/v1/player/profile', {
        params: { header: { 'x-player-id': playerId }, query: { section, after } },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'forbidden' || error?.code === 'unauthorized') return signIn()
      if (!next) throw new Error('No profile')
      setData((previous) =>
        after && previous && !next.restart
          ? { ...next, cards: [...previous.cards, ...next.cards] }
          : next,
      )
      setFailed(false)
    }
    function update() {
      void read()
        .catch(() => {
          if (!signal.aborted) setFailed(true)
        })
        .finally(() => {
          if (!section && !signal.aborted) timer = window.setTimeout(reload, 60000)
        })
    }
    if (initial || revision || after) update()
    else timer = window.setTimeout(reload, 60000)
    const key = profileChannel(playerId)
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(key) : null
    if (channel) channel.onmessage = reload
    const changed = (event: StorageEvent) => {
      if (event.key === key && event.newValue) reload()
    }
    window.addEventListener('storage', changed)
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      channel?.close()
      clearTimeout(timer)
      window.removeEventListener('storage', changed)
      window.removeEventListener('online', reload)
    }
  }, [playerId, signIn, section, after, revision, initial])

  function changed(saved: ProfileData) {
    request.current?.abort()
    setData(saved)
    announce(playerId)
    reload()
  }
  return { data, failed, reload, more, changed }
}

export function useProfileEdit({ playerId, signIn }: Identity, saved: (value: ProfileData) => void) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function save(body: Change) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setFailed(false)
    try {
      const { data, error } = await api.PATCH('/v1/player/profile', {
        params: { header: { 'x-player-id': playerId } },
        body,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      })
      if (controller.signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) throw new Error('Profile change failed')
      saved(data)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return { busy, failed, save }
}
