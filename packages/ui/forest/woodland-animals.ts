import { grass, twig } from './understory'
import { frames } from './forest-frames.data'
import { joint } from './joint'
import { deerMotion } from './deer'
import { birdOffset, branchDip, deerDuration, deerHead, ease, respondToDeer } from './forest-timing'

type Frame = keyof typeof frames
const cast = ['deer', 'fox', 'blue', 'bunny', 'squirrel', 'yellow'] as const
type Animal = (typeof cast)[number]
const duration = { deer: deerDuration, fox: 2.8, bunny: 1.6, squirrel: 1.8, blue: 1.25, yellow: 1.25 }
// Translate atlas coordinates to the two banks in the 1672 × 941 panorama.
// Apply the inverse offsets for hit testing, including the birds' moving perches.
const panoramaOffsets = {
  deer: [557, -91],
  fox: [578, -112],
  bunny: [492, -89],
  squirrel: [605, -148],
  blue: [511, -92],
  yellow: [572, -88],
} as const

export function woodlandAnimals(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  base: HTMLImageElement,
  panorama = false,
  art?: {
    yellow: {
      draw(
        x: number,
        y: number,
        time: number,
        elapsed: number | undefined,
        blueAge: number,
        returning: boolean,
      ): void
      gaze(x?: number, y?: number): void
    }
    fawn: {
      draw(t: number, reply: number, time: number): void
      head(t: number): { x: number; y: number }
      resume(t: number): number
    }
    fox(time: number, t: number | undefined, reply: number): void
    bunny(time: number, t: number | undefined, reply: number): void
    squirrel(time: number, t: number | undefined, reply: number): void
    blue(
      x: number,
      y: number,
      time: number,
      t: number | undefined,
      reply: number,
      returning: boolean,
    ): void
  },
) {
  const { yellow, fawn } = art ?? {}
  const start = new Map<Animal, number>()
  let next = 2.4
  let lastDrink = -deerDuration
  let opening = true
  let rabbitAlert = Infinity
  const reactions = new Map<Animal, number>()
  // Lead with the two encounters, then vary the order between visits.
  const order: Animal[] = [...cast]
  const blink = new Path2D('M442 639h4v5h4v4h5v3h6v-2h4v4h-4v2h-8v-3h-5v-4h-4v-4h-2z')
  const wink = new Path2D('M186 611h4v3h11v-2h4v-3h3v5h-4v2h-3v1h-12v-2h-3z')
  const perches = { blue: 0, yellow: 0 }

  function sprite(key: Frame, dx = 0, dy = 0) {
    const [x, y, w, h, left, top] = frames[key]
    ctx.drawImage(atlas, x, y, w, h, left + dx, top + dy, w, h)
  }
  function pivot(key: Frame, x: number, y: number, angle: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.translate(-x, -y)
    sprite(key)
    ctx.restore()
  }

  // The atlas includes a safety margin of replacement foliage around the deer.
  // Keep that margin out of the mist by masking the patch to the original silhouette.
  const bank = document.createElement('canvas')
  const [bx, by, bw, bh, left, top] = frames.deerBank
  if (!panorama) {
    bank.width = bw
    bank.height = bh
    const mask = bank.getContext('2d')!
    const [dx, dy, dw, dh, px, py] = frames.deer
    for (const offset of [-3, 0, 3]) {
      for (const row of [-3, 0, 3]) {
        mask.drawImage(atlas, dx, dy, dw, dh, px - left + offset, py - top + row, dw, dh)
      }
    }
    mask.globalCompositeOperation = 'source-in'
    mask.drawImage(atlas, bx, by, bw, bh, 0, 0, bw, bh)

    // Continue the adjacent sunlit clearing behind the lifted head. Feather
    // into the atlas along the back and keep the original shoreline below it.
    const clearing = document.createElement('canvas')
    clearing.width = bw
    clearing.height = bh
    const fill = clearing.getContext('2d')!
    fill.translate(bw, 0)
    fill.scale(-1, 1)
    fill.drawImage(base, 528, top, 101, bh, 0, 0, 155, bh)
    fill.globalCompositeOperation = 'destination-in'
    for (const [x, y] of [
      [155, 0],
      [0, 310],
    ] as const) {
      const fade = fill.createLinearGradient(0, 0, x, y)
      fade.addColorStop(x ? 0.32 : 0.72, '#fff')
      fade.addColorStop(1, 'transparent')
      fill.fillStyle = fade
      fill.fillRect(0, 0, 155, bh)
    }
    mask.globalCompositeOperation = 'source-atop'
    mask.drawImage(clearing, 0, 0)
  }

  let blueStart = -Infinity
  function wake(key: Animal, time: number) {
    start.set(key, time)
    if (key === 'blue') blueStart = time
    if (key === 'deer') lastDrink = time
    next = Math.max(next, time + duration[key] + (opening ? 0.6 : 0.6 + Math.random() * 1.7))
  }

  function hit(px: number, py: number, time: number) {
    return cast.find((animal) => {
      const x = panorama ? px - panoramaOffsets[animal][0] : px
      const y = panorama ? py - panoramaOffsets[animal][1] : py
      const near = (cx: number, cy: number, rx: number, ry: number) =>
        ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
      switch (animal) {
        case 'deer': {
          const head = (fawn?.head ?? deerHead)(time - (start.get('deer') ?? time))
          return (
            near(337, 487, 108, 98) ||
            near(head.x, head.y, 72, 86) ||
            (!!fawn && near(head.x, head.y - 65, 90, 53)) ||
            near((head.x + 389) / 2, (head.y + 486) / 2, 58, 56)
          )
        }
        case 'fox':
          return near(739, 568, 164, 115) || near(757, 647, 82, 47)
        case 'bunny':
          return (
            near(156, 650, 87, 115) ||
            (panorama && (start.has('bunny') ? near(166, 558, 49, 57) : near(129, 580, 54, 24)))
          )
        case 'squirrel':
          return near(926, 694, 98, 92) || (panorama && near(957, 624, 57, 49))
        case 'blue':
        case 'yellow': {
          const blue = animal === 'blue'
          const offset = birdOffset(blue, !!perches[animal], time - (start.get(animal) ?? time))
          return near(
            (blue ? 230 : 867) + offset.x,
            (blue ? 330 : 371) + offset.y + branchDip(time - (start.get(animal) ?? time)),
            86,
            78,
          )
        }
      }
    })
  }

  function lookAt(px?: number, py?: number) {
    if (!yellow) return
    if (px === undefined || py === undefined) return yellow.gaze()
    const [dx, dy] = panorama ? panoramaOffsets.yellow : [0, 0]
    yellow.gaze(px - dx - 859 - 90 * perches.yellow, py - dy - 365 - 26 * perches.yellow)
  }

  function react(key: Animal, time: number) {
    // A repeat during the release reverses the gesture at its current amplitude.
    const age = time - (reactions.get(key) ?? -Infinity)
    if (age >= 0.26) reactions.set(key, time - Math.max(0, 0.52 - age))
  }

  function notice(key: Animal, time: number) {
    react(key, time)
    next = Math.max(next, time + 1.5)
  }

  function touch(x: number, y: number, time: number, clicked = false) {
    const key = hit(x, y, time)
    if (!key) return false
    respond(key, time, clicked)
    return true
  }

  function respond(key: Animal, time: number, clicked: boolean) {
    if (clicked && key === 'squirrel') react(key, time)
    if (key === 'fox' && !start.has(key)) rabbitAlert = time + 0.7
    if (start.has(key)) {
      if (key === 'deer') {
        const elapsed = time - start.get(key)!
        const resumed = time - (fawn?.resume ?? respondToDeer)(elapsed)
        start.set(key, resumed)
        lastDrink = resumed
        next = Math.max(next, resumed + deerDuration + 0.6)
      }
      react(key, time)
    } else {
      wake(key, time)
      const index = order.indexOf(key)
      if (index >= 0) order.splice(index, 1)
    }
  }

  // Only the H5 painting needs the original joint textures and masks.
  function portraitActors() {
    const deer = deerMotion(ctx, atlas)

    const foxCoat = joint(ctx, atlas, 576, 438, 322, 244, (x, y) =>
      Math.min((641 - y) / 95, (808 - x) / 105),
    )
    const bunny = joint(
      ctx,
      atlas,
      68,
      500,
      184,
      268,
      (_, y) => (738 - y) / 103,
      (brush) => {
        // Close the notch in the atlas below the ear root before posing the skull.
        brush.globalCompositeOperation = 'destination-over'
        brush.fillStyle = '#d3a175'
        brush.beginPath()
        brush.ellipse(174, 605, 17, 12, -0.25, 0, Math.PI * 2)
        brush.fill()
      },
    )
    const nut = joint(ctx, atlas, 810, 574, 210, 216, (x, y) => Math.min((762 - y) / 49, (965 - x) / 70))
    function pulse(t: number, start: number, length: number) {
      return Math.sin(Math.PI * ease((t - start) / length))
    }

    // The panoramic bank slopes down toward the forepaws. Keep the contact
    // shadow anchored to the bank, independent of the head and tail motion.
    const moss = new Path2D(
      'M589 647h10v-3h5v-5h4v5h8v3h5v5h-32z M653 649h5v-4h5v-3h3v4h9v3h6v6h-28z M711 668h7v-5h5v-4h6v4h5v6h11v8h-34z',
    )
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    shade.addColorStop(0, 'rgba(18, 17, 9, 0.94)')
    shade.addColorStop(0.68, 'rgba(18, 22, 7, 0.73)')
    shade.addColorStop(1, 'rgba(22, 32, 12, 0)')

    function fox(t: number, reply: number) {
      if (panorama) {
        ctx.save()
        ctx.translate(732, 646)
        ctx.rotate(-0.035)
        ctx.scale(164, 30)
        ctx.fillStyle = shade
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
        // Fur under the moving brush closes the gap between the two sprites.
        ctx.fillStyle = '#713118'
        ctx.beginPath()
        ctx.ellipse(788, 616, 61, 24, -0.36, 0, Math.PI * 2)
        ctx.fill()
      }
      const awake = t > 0.28 && t < 2.3
      const dip = pulse(t, 0.06, 0.43) + pulse(t, 2.08, 0.49)
      const look = pulse(t, 0.46, 0.8) - 0.55 * pulse(t, 1.32, 0.73)
      const breathe = pulse(t, 0.32, 1.96)
      foxCoat(
        awake ? 'foxAwake' : 'fox',
        686,
        554,
        0.09 * look + 0.065 * reply - 0.045 * dip,
        3 * look + (awake ? -9 : 10) * dip,
        9 * dip - 4 * breathe - 4 * reply,
      )
      const sweep = ease((t - 0.32) / 0.64) * ease((duration.fox - t) / 0.83)
      const swing = 0.055 * reply + sweep * (0.1 + 0.058 * Math.sin((t - 0.35) * 5.1))
      pivot('brush', 842, 619, swing)
      if (panorama) {
        // Let the existing moss break up the straight lower edge of the paws.
        ctx.save()
        ctx.clip(moss)
        ctx.globalAlpha = 0.68
        const [dx, dy] = panoramaOffsets.fox
        ctx.drawImage(base, -dx, -dy, 1672, 941)
        ctx.restore()
      } else grass(ctx, 722, 681, -55 * swing)
    }

    function rabbit(t: number, reply: number) {
      const listen = ease(t / 0.34) * ease((duration.bunny - t) / 0.47)
      const sniff = pulse(t, 0.39, 0.24) + 0.7 * pulse(t, 0.72, 0.2)
      const tilt = -0.065 * listen + 0.035 * sniff - 0.04 * reply
      const dx = 4 * listen + 2 * sniff
      const dy = -5 * listen + 2 * sniff - 3 * reply
      bunny('bunny', 174, 604, tilt, dx, dy)
      ctx.save()
      ctx.translate(174 + dx, 604 + dy)
      ctx.rotate(tilt)
      ctx.translate(-174, -604)
      const swivel = ease((t - 0.08) / 0.38) * ease((duration.bunny - t) / 0.37)
      pivot('ear', 174, 604, 0.53 * listen + 0.22 * swivel + 0.17 * reply - 0.16 * pulse(t, 0.84, 0.28))
      if (t > 0.56 && t < 0.67) {
        ctx.fillStyle = '#dcab76'
        ctx.fillRect(187, 603, 19, 15)
        ctx.fillStyle = '#532c24'
        ctx.fill(wink)
      }
      ctx.restore()
    }

    function squirrel(t: number, reply: number) {
      const lift = ease(t / 0.32) * ease((duration.squirrel - t) / 0.44)
      const chew = pulse(t, 0.32, 0.23) + 0.76 * pulse(t, 0.56, 0.21) + pulse(t, 0.98, 0.26)
      const curl = pulse(t, 0.14, 0.66) - 0.59 * pulse(t, 0.91, 0.73)
      pivot('plume', 951, 730, 0.08 * reply + 0.14 * curl)
      nut(
        'squirrel',
        890,
        710,
        0.065 * lift - 0.08 * chew,
        4 * lift - 3 * chew,
        -13 * lift + 4 * chew - 3 * reply,
      )
      for (const delay of [0.49, 0.75, 1.18]) {
        const age = t - delay
        if (age < 0 || age > 0.4) continue
        ctx.fillStyle = '#ffca75'
        ctx.fillRect(850 - Math.round(age * 34), 701 + Math.round(320 * age ** 2), 4, 3)
      }
    }

    const plumage = {
      blue: joint(ctx, atlas, 143, 257, 170, 141, (_, y) => (360 - y) / 42),
      yellow: joint(ctx, atlas, 790, 309, 163, 120, (_, y) => (397 - y) / 37),
    }
    function bird(key: 'blue' | 'yellow', t: number, reply = 0) {
      const blue = key === 'blue'
      const offset = birdOffset(blue, !!perches[key], t)
      const x = offset.x
      const dip = branchDip(t)
      const y = offset.y + dip
      twig(ctx, blue ? 238 : 859, blue ? 368 : 403, perches[key] ? dip : 0, blue ? 1 : -1)
      twig(ctx, blue ? 128 : 949, blue ? 357 : 429, perches[key] ? 0 : dip, blue ? 1 : -1)
      const direction = blue ? 1 : -1
      const crouch = pulse(t, 0, 0.16) + 0.7 * pulse(t, 0.43, 0.21)
      const flight = pulse(t, 0.09, 0.38)
      const peck = blue ? pulse(t, 0.66, 0.32) + 0.52 * pulse(t, 0.99, 0.23) : -pulse(t, 0.72, 0.46)
      const rootX = blue ? 238 : 859
      const rootY = blue ? 368 : 403
      ctx.save()
      ctx.translate(rootX + x, rootY + y)
      ctx.rotate(direction * (0.11 * reply + 0.11 * crouch - 0.19 * flight + 0.06 * peck))
      ctx.scale(1, 1 - 0.085 * crouch + 0.035 * flight)
      ctx.translate(-rootX, -rootY)
      plumage[key](
        key,
        blue ? 237 : 858,
        blue ? 336 : 369,
        direction * (0.32 * peck + 0.12 * reply),
        direction * 4 * peck,
        7 * peck,
      )
      ctx.restore()
    }

    return { deer, fox, rabbit, squirrel, bird }
  }
  const original = art ? undefined : portraitActors()

  let sent = -Infinity
  function deliver(time: number) {
    sent = time
    if (start.has('blue')) react('blue', time)
    else wake('blue', time)
  }

  function letter(x: number, y: number, age: number) {
    ctx.save()
    ctx.translate(x, y - Math.round(age * 44))
    ctx.globalAlpha = Math.min(1, age * 8, (1 - age) * 5)
    ctx.fillStyle = '#442d26'
    ctx.fillRect(0, 0, 60, 44)
    ctx.fillStyle = '#fff2bd'
    ctx.fillRect(4, 4, 52, 36)
    ctx.fillStyle = '#a85d2b'
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(4 + i * 5, 6 + i * 4, 6, 5)
      ctx.fillRect(50 - i * 5, 6 + i * 4, 6, 5)
    }
    ctx.fillStyle = '#dd522c'
    ctx.fillRect(24, 21, 12, 12)
    ctx.fillStyle = '#ffcf46'
    ctx.fillRect(66, -4, 15, 5)
    ctx.fillRect(71, -9, 5, 15)
    ctx.restore()
  }

  function prepare(time: number) {
    if (time >= rabbitAlert) {
      rabbitAlert = Infinity
      if (!start.has('bunny')) wake('bunny', time)
    }
    if (time >= next) {
      if (!order.length) {
        opening = false
        const remaining = [...cast]
        while (remaining.length) {
          const index = Math.floor(Math.random() * remaining.length)
          order.push(...remaining.splice(index, 1))
        }
      }
      wake(order.shift()!, time)
    }
    for (const [key, since] of start) {
      if (time - since < duration[key]) continue
      if (key === 'blue' || key === 'yellow') perches[key] = 1 - perches[key]
      start.delete(key)
      if (time - (reactions.get(key) ?? -Infinity) >= 0.52) reactions.delete(key)
    }
    if (panorama) return
    // Restore the forest behind moving silhouettes before laying mist over the valley.
    for (const key of cast) {
      const moving = !!art || start.has(key) || time - (reactions.get(key) ?? -Infinity) < 0.52
      if (key === 'deer') {
        if (moving) ctx.drawImage(bank, left, top)
      } else if (moving || ((key === 'blue' || key === 'yellow') && perches[key])) sprite(`${key}Bank`)
    }
  }

  function pose(key: Animal, time: number) {
    const since = start.get(key)
    const age = time - (reactions.get(key) ?? -Infinity)
    const reply = age < 0.52 ? Math.sin(Math.PI * ease(age / 0.52)) : 0
    if (art) {
      const t = since === undefined ? undefined : time - since
      if (key === 'deer') return art.fawn.draw(t ?? 0, reply, time)
      if (key !== 'blue' && key !== 'yellow') return art[key](time, t, reply)
      const blue = key === 'blue'
      const returning = !!perches[key]
      const offset = birdOffset(blue, returning, t ?? 0)
      const dip = branchDip(t ?? 0)
      const x = blue ? 238 : 859
      const y = blue ? 368 : 403
      twig(ctx, x, y, returning ? dip : 0, blue ? 1 : -1)
      twig(ctx, blue ? 128 : 949, blue ? 357 : 429, returning ? 0 : dip, blue ? 1 : -1)
      if (blue) return art.blue(x + offset.x, y + offset.y + dip, time, t, reply, returning)
      return art.yellow.draw(x + offset.x, y + offset.y + dip, time, t, time - blueStart, returning)
    }
    if (!original) return
    const { deer, fox, rabbit, squirrel, bird } = original
    if (since === undefined && !reply && !panorama) {
      // The portrait painting already includes the resting silhouettes.
      if (key === 'blue' || key === 'yellow') bird(key, 0)
      else if (key === 'deer' || key === 'fox') {
        sprite(key)
        if (key === 'fox') grass(ctx, 722, 681, 0)
      }
      return
    }
    const elapsed = since === undefined ? 0 : time - since
    switch (key) {
      case 'deer':
        deer(elapsed, reply)
        break
      case 'fox':
        fox(elapsed, reply)
        break
      case 'bunny':
        rabbit(elapsed, reply)
        break
      case 'squirrel':
        squirrel(elapsed, reply)
        break
      default:
        bird(key, elapsed, reply)
    }
  }

  function draw(time: number) {
    for (const key of cast) {
      ctx.save()
      if (panorama) {
        const [x, y] = panoramaOffsets[key]
        ctx.translate(x, y)
      }
      pose(key, time)
      if (!fawn && key === 'deer' && !start.has('deer') && time % 7.2 > 7.03) {
        ctx.fillStyle = '#bc6d36'
        ctx.fillRect(444, 634, 19, 21)
        ctx.fillStyle = '#45231b'
        ctx.fill(blink)
      }
      if (!art && key === 'bunny' && !start.has('bunny') && time % 5.6 > 5.44) {
        ctx.fillStyle = '#dcab76'
        ctx.fillRect(187, 603, 19, 15)
        ctx.fillStyle = '#532c24'
        ctx.fill(wink)
      }
      ctx.restore()
    }
    if (time - sent < 1) {
      const offset = birdOffset(true, !!perches.blue, time - (start.get('blue') ?? time))
      letter(284 + offset.x, 268 + offset.y, time - sent)
    }
    return time - lastDrink
  }
  return { prepare, draw, touch, deliver, hit, notice, respond, lookAt }
}
