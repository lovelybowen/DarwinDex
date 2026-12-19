import { useEffect, useState } from 'react'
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
