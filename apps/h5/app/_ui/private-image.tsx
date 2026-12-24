import { decodePrivateImage } from '../_lib/private-image'
import { useEffect, useState, type ReactNode } from 'react'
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
  placeholder,
  onDenied,
}: {
  read: ImageRead
  playerId: string
  id: string
  alt?: string
  timeout?: number
  placeholder?: ReactNode
  onDenied?: () => void
}) {
  const [src, setSrc] = useState<string | null>()
  useEffect(() => {
    const controller = new AbortController()
    const signal = timeout
      ? AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)])
      : controller.signal
    async function load() {
      const { data, error } = await read(playerId, id, signal)
      if (controller.signal.aborted) return
      if (signal.aborted) return setSrc(null)
      if (error?.code === 'forbidden' || error?.code === 'unauthorized') {
        setSrc(null)
        return onDenied?.()
      }
      if (!data) return setSrc(null)
      const url = await decodePrivateImage(data, controller.signal)
      if (!controller.signal.aborted) setSrc(url)
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setSrc(null)
    })
    return () => controller.abort()
  }, [read, playerId, id, timeout, onDenied])
  if (src === undefined && placeholder) return placeholder
  return src ? <img src={src} alt={alt} /> : <Icon name="paw" />
}
