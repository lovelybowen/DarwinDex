import { useEffect, useState } from 'react'
import { Icon } from './icon'

type ImageRead = (
  playerId: string,
  id: string,
  signal: AbortSignal,
) => Promise<{
  data?: Blob
  error?: { code: string }
}>

export function PrivateImage({
  read,
  playerId,
  id,
  alt = '',
  timeout,
  onDenied,
}: {
  read: ImageRead
  playerId: string
  id: string
  alt?: string
  timeout?: number
  onDenied?: () => void
}) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    const signal = timeout
      ? AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)])
      : controller.signal
    let url: string | undefined
    async function load() {
      const { data, error } = await read(playerId, id, signal)
      if (signal.aborted) return
      if (error?.code === 'forbidden' || error?.code === 'unauthorized') return onDenied?.()
      if (data) {
        url = URL.createObjectURL(data)
        setSrc(url)
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setSrc(undefined)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [read, playerId, id, timeout, onDenied])
  return src ? <img src={src} alt={alt} /> : <Icon name="paw" />
}
