import { useEffect, useRef, useState } from 'react'
import { playerApi } from '../auth'

export function readIllustration(playerId: string, id: string, signal: AbortSignal) {
  return playerApi.GET('/v1/player/cards/{id}/illustration', {
    params: { header: { 'x-player-id': playerId }, path: { id } },
    signal,
    parseAs: 'blob',
  })
}

export function useAsset(asset: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(asset)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [asset])
  return url
}

export function useCollectedAccess(
  playerId: string,
  cardId: string,
  revoked: (offline?: boolean) => void,
  signIn: () => void,
) {
  const channel = useRef<BroadcastChannel | null>(null)
  const onRevoked = useRef(revoked)
  useEffect(() => {
    onRevoked.current = revoked
  }, [revoked])
  useEffect(() => {
    const controller = new AbortController()
    const events = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    channel.current = events
    if (events)
      events.onmessage = ({ data }) => {
        if (data?.deleted === cardId) onRevoked.current()
      }
    let timer: number
    async function verify() {
      try {
        const { response } = await playerApi.GET('/v1/player/cards/{id}/original', {
          params: { header: { 'x-player-id': playerId }, path: { id: cardId }, query: { verify: '1' } },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
          parseAs: 'blob',
        })
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) return signIn()
        if (!response.ok) return onRevoked.current(response.status >= 500)
        timer = window.setTimeout(verify, 10000)
      } catch {
        if (!controller.signal.aborted) onRevoked.current(true)
      }
    }
    timer = window.setTimeout(verify, 10000)
    return () => {
      controller.abort()
      clearTimeout(timer)
      events?.close()
      channel.current = null
    }
  }, [playerId, cardId, signIn])

  return () => channel.current?.postMessage({ deleted: cardId })
}
