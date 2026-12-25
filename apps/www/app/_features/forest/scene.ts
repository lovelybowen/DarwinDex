import { companions } from './companions'
import { fawn } from './fawn'
import { yellowBird } from './yellow-bird'
import { forestWeather, stream, woodlandAnimals } from '@darwindex/ui/forest'

import bank from '../../_art/forest-bank.avif'
import encounter from '../../_art/forest-encounter.avif'
import frames from '../../_art/forest-frames.avif'
import deerArt from '../../_art/forest-fawn.avif'
import fox from '../../_art/forest-fox-blue.avif'
import rabbit from '../../_art/forest-rabbit-squirrel.avif'
import yellow from '../../_art/forest-yellow.avif'

async function layer(art: { src: string }, fallback: string, avif: boolean) {
  const image = new Image()
  image.fetchPriority = 'low'
  if (avif) {
    image.src = art.src
    try {
      await image.decode()
      return image
    } catch {
      // Retry the original sheet if this transfer or decoder failed.
    }
  }
  image.src = fallback
  await image.decode()
  return image
}

export async function loadScene(wide: boolean, avif: boolean) {
  const [base, atlas, deer, foxSheet, rabbitSheet, yellowSheet] = await Promise.all([
    wide ? layer(bank, '/forest-bank.webp', avif) : layer(encounter, '/forest-encounter.webp', avif),
    wide ? new Image() : layer(frames, '/forest-frames.webp', avif),
    layer(deerArt, '/forest-fawn.webp', avif),
    layer(fox, '/forest-fox-blue.webp', avif),
    layer(rabbit, '/forest-rabbit-squirrel.webp', avif),
    layer(yellow, '/forest-yellow.webp', avif),
  ])
  return (canvas: HTMLCanvasElement) =>
    startScene(canvas, { base, atlas, deer, foxSheet, rabbitSheet, yellowSheet }, wide)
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
