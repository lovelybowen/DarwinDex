import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi } from '../auth'

type Balance = components['schemas']['ScanBalance']
type Snapshot = Pick<Balance, 'serverTime' | 'resetAt'>

export function useScanBalance(playerId: string, snapshot: Snapshot | undefined, signIn: () => void) {
  const [latest, setLatest] = useState<{ source: Snapshot; balance: Balance }>()
  useEffect(() => {
    if (!snapshot?.resetAt) return
    const controller = new AbortController()
    const { signal } = controller
    let pending = false
    async function read() {
      if (document.hidden || pending || !navigator.onLine) return
      pending = true
      try {
        const { data, error } = await playerApi.GET('/v1/player/scan-balance', {
          params: { header: { 'x-player-id': playerId } },
          signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        })
        if (signal.aborted) return
        if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
        if (data && snapshot && Date.parse(data.resetAt) === Date.parse(snapshot.resetAt))
          setLatest({ source: snapshot, balance: data })
      } catch {
        return
      } finally {
        pending = false
      }
    }
    const timer = window.setInterval(read, 4000)
    document.addEventListener('visibilitychange', read)
    window.addEventListener('online', read)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
      window.removeEventListener('online', read)
    }
  }, [playerId, snapshot, signIn])
  return latest && latest.source === snapshot ? latest.balance : undefined
}

export function useResetClock(resetAt: string, serverTime: string) {
  const [now, setNow] = useState(() => (serverTime ? Date.parse(serverTime) : Date.now()))
  useEffect(() => {
    const initial = serverTime ? Date.parse(serverTime) : Date.now()
    setNow(initial)
    const start = performance.now()
    const timer = setInterval(() => setNow(initial + performance.now() - start), 1000)
    return () => clearInterval(timer)
  }, [serverTime])
  const seconds = Math.max(0, Math.ceil((Date.parse(resetAt) - now) / 1000))
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return time
}

export { ScanDisplay } from './scan-display'
