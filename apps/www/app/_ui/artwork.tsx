import { type ComponentPropsWithoutRef, useState } from 'react'
import s from './artwork.module.css'

type Props = ComponentPropsWithoutRef<'img'> & {
  src: string
  preview?: string
  avif?: string
  thumbnail?: string
  portrait?: { avif: string; src: string }
  backdrop?: string
  failureLabel?: string
}

// Keep the same frame through the initial request, fallback and decode.
export function Artwork({
  preview,
  avif,
  portrait,
  backdrop,
  thumbnail,
  failureLabel,
  src,
  srcSet,
  ...props
}: Props) {
  const [retry, setRetry] = useState<string>()
  const [state, setState] = useState<'pending' | 'loaded' | 'failed'>('pending')
  const media = '(max-aspect-ratio: 4/5)'

  return (
    <picture
      className={backdrop ? s.backdrop : s.art}
      data-scene={backdrop}
      style={{
        backgroundImage: backdrop ? `var(--preview-${backdrop})` : preview && `url("${preview}")`,
      }}
    >
      {portrait && !retry && (
        <>
          <source media={media} type="image/avif" srcSet={portrait.avif} />
          <source media={media} srcSet={portrait.src} />
        </>
      )}
      {avif && !retry && <source type="image/avif" srcSet={avif} />}
      <img
        {...props}
        src={retry ?? src}
        srcSet={retry ? undefined : srcSet}
        data-loaded={state === 'loaded'}
        data-pending={state === 'pending'}
        onLoad={async (event) => {
          const image = event.currentTarget
          const current = image.currentSrc
          try {
            await image.decode()
          } catch {
            if (!image.naturalWidth) return
          }
          if (image.currentSrc === current) setState('loaded')
        }}
        onError={(event) => {
          const current = event.currentTarget.currentSrc
          const original = portrait && matchMedia(media).matches ? portrait.src : src
          const alternate = current === new URL(original, document.baseURI).href ? thumbnail : original
          if (!retry && alternate) {
            setState('pending')
            setRetry(alternate)
          } else setState('failed')
        }}
      />
      {state === 'failed' && failureLabel && <span className={s.notice}>{failureLabel}</span>}
    </picture>
  )
}
