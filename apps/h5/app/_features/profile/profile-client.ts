import { useEffect, useRef, useState } from 'react'
import type { paths } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'
import type { Identity, ProfileData } from '../profile-data'

export type Change = paths['/v1/player/profile']['patch']['requestBody']['content']['application/json']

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
