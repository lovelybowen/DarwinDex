import { type ComponentPropsWithoutRef, useState } from 'react'
import s from './artwork.module.css'

type Props = ComponentPropsWithoutRef<'img'> & {
  src: string
  preview?: string
  avif?: string
  thumbnail?: string
}

// Keep the preview underneath the image through decoding, retries and slow connections.
export function Artwork({ preview, avif, thumbnail, src, srcSet, ...props }: Props) {
  const [retry, setRetry] = useState<string>()
  const [loaded, setLoaded] = useState(false)

  return (
    <picture className={s.art} style={{ backgroundImage: preview && `url("${preview}")` }}>
      {avif && !retry && <source type="image/avif" srcSet={avif} />}
      <img
        {...props}
        src={retry ?? src}
        srcSet={retry ? undefined : srcSet}
        data-loaded={loaded}
        onLoad={() => setLoaded(true)}
        onError={(event) => {
          setLoaded(false)
          if (retry) return
          const current = event.currentTarget.currentSrc
          const alternate = current === new URL(src, document.baseURI).href ? thumbnail : src
          if (alternate) setRetry(alternate)
        }}
      />
    </picture>
  )
}
