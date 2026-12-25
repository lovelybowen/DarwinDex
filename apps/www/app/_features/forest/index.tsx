import { useEffect, useRef, useState, type RefObject } from 'react'
import s from './still.module.css'
import landscape from '../../_art/forest-rest.avif'
import portraitArt from '../../_art/forest-portrait-rest.avif'

export function Still({
  direct,
  imageRef,
}: {
  direct?: boolean
  imageRef?: RefObject<HTMLImageElement | null>
}) {
  const [fallback, setFallback] = useState(false)
  const media = direct ? 'all' : '(orientation: portrait), (pointer: coarse) and (hover: none)'
  return (
    <picture className={s.still} data-direct={direct}>
      {!fallback && <source media={media} type="image/avif" srcSet={portraitArt.src} />}
      <source media={media} srcSet="/forest-portrait-rest.webp" />
      {!fallback && <source type="image/avif" srcSet={landscape.src} />}
      <img
        ref={(image) => {
          if (imageRef) imageRef.current = image
          // A failed preload can fire its error before React attaches the handler.
          if (image?.complete && !image.naturalWidth) {
            if (!fallback) setFallback(true)
            else image.style.visibility = 'hidden'
          }
        }}
        alt=""
        fetchPriority="high"
        src="/forest-rest.webp"
        onLoad={(e) => {
          e.currentTarget.style.visibility = ''
        }}
        onError={(e) => {
          if (!fallback) setFallback(true)
          else e.currentTarget.style.visibility = 'hidden'
        }}
      />
    </picture>
  )
}

export function Forest({ direct }: { direct?: boolean }) {
  const still = useRef<HTMLImageElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (direct === undefined) return
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData) return
    const canvas = ref.current!
    const motion = matchMedia('(prefers-reduced-motion: no-preference)')
    const portrait = matchMedia('(orientation: portrait)')
    let visible = false
    let generation = 0
    let scene: { pause(): void; resume(): void; stop(): void } | undefined

    function refresh() {
      const current = ++generation
      scene?.stop()
      scene = undefined
      if (!motion.matches || !visible) return
      const wide = !direct && !portrait.matches

      // Give the complete painting the connection before starting optional work.
      const image = still.current!
      const active = () => current === generation && visible
      async function animate() {
        await image.decode()
        if (!active()) return
        const { loadScene } = await import('./scene')
        if (!active()) return
        const start = await loadScene(wide, image.currentSrc.endsWith('.avif'))
        if (active()) scene = start(canvas)
      }
      void animate().catch(() => {
        // Keep the still and the entry controls usable even without animation.
      })
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      if (!visible) scene?.pause()
      else if (scene) scene.resume()
      else refresh()
    })
    observer.observe(canvas)
    motion.addEventListener('change', refresh)
    portrait.addEventListener('change', refresh)
    return () => {
      generation++
      observer.disconnect()
      scene?.stop()
      motion.removeEventListener('change', refresh)
      portrait.removeEventListener('change', refresh)
    }
  }, [direct])

  return (
    <>
      <Still direct={direct} imageRef={still} />
      <canvas ref={ref} aria-hidden="true" />
    </>
  )
}
