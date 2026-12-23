import { useEffect, useRef, type RefObject } from 'react'
import { woodlandAnimals } from './woodland-animals'
import { forestWeather } from './forest-weather'
import { stream } from './stream'
import s from './woodland-motion.module.css'

export function WoodlandMotion({
  painting,
  delivery,
}: {
  painting: RefObject<HTMLImageElement | null>
  delivery: RefObject<number>
}) {
  const layer = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = layer.current!
    const base = painting.current!
    const form = canvas.closest('form')!
    const motion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 560px)')
    const atlas = new Image()
    let scene: ReturnType<typeof animate>
    let disposed = false

    function update() {
      if (disposed) return
      if (!motion.matches) {
        scene?.pause()
        return
      }
      if (!atlas.src) {
        atlas.src = '/forest-frames.webp'
        // Leave the original, complete painting in place if the atlas fails.
        void atlas.decode().then(update, () => {})
      } else if (atlas.complete && atlas.naturalWidth) {
        scene ??= animate(canvas, form, base, atlas, motion, delivery)
        scene?.sync()
      }
    }
    motion.addEventListener('change', update)
    update()
    return () => {
      disposed = true
      motion.removeEventListener('change', update)
      scene?.stop()
    }
  }, [painting, delivery])

  return <canvas className={s.motion} width="1024" height="1536" aria-hidden ref={layer} />
}

function animate(
  canvas: HTMLCanvasElement,
  form: HTMLFormElement,
  base: HTMLImageElement,
  atlas: HTMLImageElement,
  motion: MediaQueryList,
  delivery: RefObject<number>,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const animals = woodlandAnimals(ctx, atlas, base)
  const weather = forestWeather(ctx, base)
  const water = stream(ctx, base)
  const events = new AbortController()
  const options = { signal: events.signal }
  let request = 0
  let previous = 0
  let time = 0
  let drift = 0
  let target = 0
  let press: PointerEvent | undefined
  let dragged = false

  function tick(now: number) {
    request = requestAnimationFrame(tick)
    if (previous && now - previous < 1000 / 25 - 1) return
    const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0
    previous = now
    time += delta
    drift += (target - drift) * Math.min(1, delta * 6)
    ctx!.clearRect(0, 0, canvas.width, canvas.height)
    if (delivery.current) {
      if (now - delivery.current < 1200) animals.deliver(time)
      delivery.current = 0
    }
    animals.prepare(time)
    const light = weather.distance(time, drift)
    const deerElapsed = animals.draw(time)
    water.draw(time, deerElapsed, light)
    weather.foreground(time, drift)
  }

  function pause() {
    cancelAnimationFrame(request)
    previous = request = target = 0
    press = undefined
  }
  function sync() {
    if (
      !motion.matches ||
      document.hidden ||
      form.querySelector('input[type=email]:focus, dialog[open]')
    )
      pause()
    else if (!request) request = requestAnimationFrame(tick)
  }
  const observer = new MutationObserver(sync)
  observer.observe(form, { subtree: true, attributes: true, attributeFilter: ['open'] })
  document.addEventListener('visibilitychange', sync, options)
  form.addEventListener('focusin', sync, options)
  form.addEventListener('focusout', sync, options)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      press = e
      dragged = false
    },
    options,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isPrimary || !request) return
      const box = canvas.getBoundingClientRect()
      target = Math.max(
        -1,
        Math.min(
          1,
          press ? (e.clientX - press.clientX) / 70 : (2 * (e.clientX - box.left)) / box.width - 1,
        ),
      )
      if (press && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > 9) dragged = true
    },
    options,
  )
  function release() {
    target = 0
    press = undefined
  }
  canvas.addEventListener('pointerleave', release, options)
  canvas.addEventListener('pointercancel', release, options)
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const tap =
        request &&
        !dragged &&
        press?.pointerId === e.pointerId &&
        Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) <= 9
      release()
      if (!tap) return
      const box = canvas.getBoundingClientRect()
      const x = ((e.clientX - box.left) * canvas.width) / box.width
      const y = ((e.clientY - box.top) * canvas.height) / box.height
      if (!weather.touch(x, y, time) && !animals.touch(x, y, time)) water.touch(x, y, time)
    },
    options,
  )
  function stop() {
    pause()
    observer.disconnect()
    events.abort()
    ctx!.clearRect(0, 0, canvas.width, canvas.height)
  }
  return { sync, pause, stop }
}
