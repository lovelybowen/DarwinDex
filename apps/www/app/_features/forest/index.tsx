import { companions } from './companions'
import { fawn } from './fawn'
import { yellowBird } from './yellow-bird'
import { useEffect, useRef } from 'react'
import { forestWeather, stream, woodlandAnimals } from '@darwindex/ui/forest'

export function Forest({ direct }: { direct?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (direct === undefined) return
    const canvas = ref.current!
    const motion = matchMedia('(prefers-reduced-motion: no-preference)')
    const portrait = matchMedia('(orientation: portrait)')
    let visible = false
    let generation = 0
    let scene: ReturnType<typeof startScene>

    function refresh() {
      const current = ++generation
      scene?.stop()
      scene = undefined
      if (!motion.matches || !visible) return
      const wide = !direct && !portrait.matches
      const base = new Image()
      const atlas = new Image()
      const deer = new Image()
      const yellowSheet = new Image()
      yellowSheet.src = '/forest-yellow.webp'
      const foxSheet = new Image()
      const rabbitSheet = new Image()
      foxSheet.src = '/forest-fox-blue.webp'
      rabbitSheet.src = '/forest-rabbit-squirrel.webp'
      deer.src = '/forest-fawn.webp'
      base.src = wide ? '/forest-bank.webp' : '/forest-encounter.webp'
      if (!wide) atlas.src = '/forest-frames.webp'
      // CSS keeps the complete still visible until all layers can be drawn.
      void Promise.all([
        base.decode(),
        !wide && atlas.decode(),
        deer.decode(),
        yellowSheet.decode(),
        foxSheet.decode(),
        rabbitSheet.decode(),
      ]).then(
        () => {
          if (current === generation && visible)
            scene = startScene(canvas, { base, atlas, deer, foxSheet, rabbitSheet, yellowSheet }, wide)
        },
        () => {},
      )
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

  return <canvas ref={ref} aria-hidden="true" />
}

function startScene(
  canvas: HTMLCanvasElement,
  sheets: Record<
    'base' | 'atlas' | 'deer' | 'foxSheet' | 'rabbitSheet' | 'yellowSheet',
    HTMLImageElement
  >,
  wide: boolean,
) {
  const { base, atlas, deer, foxSheet, rabbitSheet, yellowSheet } = sheets
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = wide ? 1672 : 1024
  canvas.height = wide ? 941 : 1536
  const animals = woodlandAnimals(ctx, atlas, base, wide, {
    yellow: yellowBird(ctx, yellowSheet),
    fawn: fawn(ctx, deer),
    ...companions(ctx, foxSheet, rabbitSheet),
  })
  const weather = forestWeather(ctx, base, wide)
  const water = stream(ctx, base, wide, { drinkingY: 688, ambientFish: true })
  const dx = wide ? 515 : 0
  const dy = wide ? -100 : 0
  const events = new AbortController()
  const options = { signal: events.signal }
  let frame = 0
  let previous = 0
  let time = 0
  let drift = 0
  let target = 0
  let press: PointerEvent | undefined
  let pressedAnimal: ReturnType<typeof animals.hit>
  let hovered: ReturnType<typeof animals.hit>
  let inView = true
  let hoverSince = Infinity
  let pointer: { x: number; y: number } | undefined

  function updatePointer(moved: boolean) {
    if (pointer && !press) {
      const { x, y } = pointer
      const under = animals.hit(x, y, time)
      if (under === 'yellow') animals.lookAt(x, y)
      else if (hovered === 'yellow') animals.lookAt()
      if (under !== hovered) {
        hovered = under
        hoverSince = moved && under ? time : Infinity
      }
      const cursor = under || water.hit(x, y) || weather.hit(x - dx, y - dy) >= 0 ? 'pointer' : ''
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor
    }
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (previous && now - previous < 1000 / 30 - 1) return
    const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0
    previous = now
    time += delta
    drift += (target - drift) * Math.min(1, delta * 6)
    updatePointer(false)
    if (hovered && time - hoverSince >= 0.18) {
      animals.notice(hovered, time)
      hoverSince = Infinity
    }
    ctx!.drawImage(base, 0, 0, canvas.width, canvas.height)
    animals.prepare(time)
    ctx!.save()
    ctx!.translate(dx, dy)
    const light = weather.distance(time, drift)
    ctx!.restore()
    const elapsed = animals.draw(time)
    water.draw(time, elapsed, light)
    ctx!.save()
    ctx!.translate(dx, dy)
    weather.foreground(time, drift)
    ctx!.restore()
  }

  function position(e: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - box.left) * canvas.width) / box.width,
      y: ((e.clientY - box.top) * canvas.height) / box.height,
    }
  }

  function reset() {
    animals.lookAt()
    target = 0
    hoverSince = Infinity
    pointer = undefined
    pressedAnimal = hovered = press = undefined
    canvas.style.cursor = ''
  }

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!frame || !e.isPrimary) return
      if (press && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > 9)
        press = undefined
      const point = position(e)
      target = (2 * point.x) / canvas.width - 1
      if (e.pointerType !== 'mouse' || e.buttons) return
      pointer = point
      updatePointer(true)
    },
    options,
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      press = e
      const { x, y } = position(e)
      pressedAnimal = animals.hit(x, y, time)
      hoverSince = Infinity
    },
    options,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!frame || press?.pointerId !== e.pointerId) return
      const tap = Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) <= 9
      press = undefined
      if (!tap) return
      const { x, y } = position(e)
      if (pressedAnimal) animals.respond(pressedAnimal, time, true)
      else if (!weather.touch(x - dx, y - dy, time) && !animals.touch(x, y, time, true))
        water.touch(x, y, time)
    },
    options,
  )
  canvas.addEventListener('pointerleave', reset, options)
  canvas.addEventListener('pointercancel', reset, options)

  function sync() {
    if (document.hidden || !inView) {
      cancelAnimationFrame(frame)
      previous = frame = 0
      reset()
    } else if (!frame) frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', sync, options)
  sync()
  return {
    pause() {
      inView = false
      sync()
    },
    resume() {
      inView = true
      sync()
    },
    stop() {
      inView = false
      sync()
      events.abort()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    },
  }
}
