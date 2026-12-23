import { grass, twig } from './understory'
import { frames } from './forest-frames.data'
import { deerMotion } from './deer'
import { birdOffset, branchDip, deerDuration } from './forest-timing'

type Frame = keyof typeof frames
const cast = ['deer', 'fox', 'blue', 'bunny', 'squirrel', 'yellow'] as const
type Animal = (typeof cast)[number]
const duration = { deer: deerDuration, fox: 2.8, bunny: 1.6, squirrel: 1.8, blue: 1.25, yellow: 1.25 }
export function woodlandAnimals(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  base: HTMLImageElement,
) {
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

  function wake(key: Animal, time: number) {
    start.set(key, time)
    if (key === 'deer') lastDrink = time
    next = Math.max(next, time + duration[key] + (opening ? 0.6 : 0.6 + Math.random() * 1.7))
  }

  function touch(x: number, y: number, time: number) {
    const near = (cx: number, cy: number, rx: number, ry: number) =>
      ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    const key = cast.find((animal) => {
      switch (animal) {
        case 'deer':
          return (
            near(337, 521, 115, 153) ||
            near(456, 614, 79, 80) ||
            (start.has('deer') && near(432, 362, 107, 130))
          )
        case 'fox':
          return near(739, 568, 164, 115) || near(757, 647, 82, 47)
        case 'bunny':
          return near(156, 650, 87, 115)
        case 'squirrel':
          return near(926, 694, 98, 92)
        case 'blue':
        case 'yellow': {
          const blue = animal === 'blue'
          const offset = birdOffset(blue, !!perches[animal], time - (start.get(animal) ?? time))
          return near((blue ? 230 : 867) + offset.x, (blue ? 330 : 371) + offset.y, 86, 78)
        }
      }
    })
    if (!key) return false
    if (key === 'fox' && !start.has(key)) rabbitAlert = time + 0.7
    if (start.has(key)) {
      reactions.set(key, time)
    } else {
      wake(key, time)
      const index = order.indexOf(key)
      if (index >= 0) order.splice(index, 1)
    }
    return true
  }

  const deer = deerMotion(ctx, atlas)

  function fox(t: number, reply: number) {
    const awake = t > 0.23 && t < 2.34
    const angle = 0.18 * reply + 0.16 * Math.sin(t * 9) * Math.max(0, 1 - t / 0.75)
    const pose = awake ? 'foxAwake' : 'fox'
    // Separate the ear tips at the brow. The head stays planted through the flick.
    const brow = awake ? 502 : 499
    ctx.save()
    ctx.beginPath()
    ctx.rect(580, brow, 320, 180)
    ctx.clip()
    sprite(pose)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(580, 440, 320, brow - 439)
    ctx.clip()
    pivot(pose, 691, brow, angle)
    ctx.restore()
    const sweep = Math.sin((Math.PI * t) / duration.fox) ** 2
    const swing = 0.18 * reply + sweep * (0.18 + 0.12 * Math.sin(t * 6))
    pivot('brush', 842, 619, swing)
    grass(ctx, 722, 681, -55 * swing)
  }

  function rabbit(t: number, reply: number) {
    if (t < 0.16 || t > 1.39) {
      pivot('ear', 177, 607, Math.sin(t * 21) * 0.21)
      sprite('bunny')
    } else {
      // Alternating flicks at the base of each upright ear.
      ctx.save()
      ctx.beginPath()
      ctx.rect(75, 602, 155, 160)
      ctx.clip()
      sprite('ears')
      ctx.restore()
      for (const [left, root, delay] of [
        [120, 164, 0.22],
        [175, 188, 0.65],
      ] as const) {
        const flick = Math.max(0, Math.min(1, (t - delay) / 0.36))
        ctx.save()
        ctx.beginPath()
        ctx.rect(left, 520, 55, 83)
        ctx.clip()
        pivot('ears', root, 602, -0.19 * reply - 0.15 * Math.sin(flick * 2 * Math.PI))
        ctx.restore()
      }
      ctx.fillStyle = '#a6553c'
      ctx.fillRect(215, 622 + Math.round(2 * Math.sin(t * 25)), 6, 4)
    }
  }

  function squirrel(t: number, reply: number) {
    pivot(
      'plume',
      951,
      730,
      0.16 * reply + 0.14 * Math.sin(t * 5) * Math.sin((Math.PI * t) / duration.squirrel),
    )
    if (t < 0.15 || t > 1.62) sprite('squirrel')
    else {
      // Move the nut and muzzle together without lifting the feet off the branch.
      sprite('nibble')
      ctx.save()
      ctx.beginPath()
      ctx.rect(830, 610, 75, 120)
      ctx.clip()
      sprite('nibble', 0, Math.round(3 * Math.sin(t * 22)))
      ctx.restore()
      for (const delay of [0.46, 0.94]) {
        const age = t - delay
        if (age < 0 || age > 0.44) continue
        ctx.fillStyle = '#ffca75'
        ctx.fillRect(855 - Math.round(age * 43), 710 + Math.round(284 * age ** 2), 5, 4)
      }
    }
  }

  let sent = -Infinity
  function deliver(time: number) {
    sent = time
    if (start.has('blue')) reactions.set('blue', time)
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

  function bird(key: 'blue' | 'yellow', t: number, reply = 0) {
    const blue = key === 'blue'
    const offset = birdOffset(blue, !!perches[key], t)
    const x = offset.x
    const dip = branchDip(t)
    const y = offset.y + dip - Math.round(12 * reply)
    twig(ctx, blue ? 238 : 859, blue ? 368 : 403, perches[key] ? dip : 0, blue ? 1 : -1)
    twig(ctx, blue ? 128 : 949, blue ? 357 : 429, perches[key] ? 0 : dip, blue ? 1 : -1)
    if (t > 0.65 && t < 1.12) sprite(blue ? 'preen' : 'groom', x, y)
    else if (!perches[key] && t > 0 && t < 0.65) {
      ctx.save()
      ctx.translate(2 * (x + (blue ? 238 : 859)), 0)
      ctx.scale(-1, 1)
      sprite(key, x, y)
      ctx.restore()
    } else sprite(key, x, y)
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
      reactions.delete(key)
    }
    // Restore the forest behind moving silhouettes before laying mist over the valley.
    for (const key of cast) {
      if (key === 'deer') {
        if (start.has(key)) ctx.drawImage(bank, left, top)
      } else if (start.has(key) || ((key === 'blue' || key === 'yellow') && perches[key]))
        sprite(`${key}Bank`)
    }
  }

  function draw(time: number) {
    for (const key of cast) {
      const since = start.get(key)
      if (since === undefined) {
        if (key === 'blue' || key === 'yellow') bird(key, 0)
        else if (key === 'deer' || key === 'fox') {
          sprite(key)
          if (key === 'fox') grass(ctx, 722, 681, 0)
        }
        continue
      }
      const elapsed = time - since
      const age = time - (reactions.get(key) ?? -Infinity)
      const reply = age < 0.45 ? Math.sin((age * Math.PI) / 0.45) : 0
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
    if (time - sent < 1) {
      const offset = birdOffset(true, !!perches.blue, time - (start.get('blue') ?? time))
      letter(284 + offset.x, 268 + offset.y, time - sent)
    }
    if (!start.has('deer') && time % 7.2 > 7.03) {
      ctx.fillStyle = '#bc6d36'
      ctx.fillRect(444, 634, 19, 21)
      ctx.fillStyle = '#45231b'
      ctx.fill(blink)
    }
    if (!start.has('bunny') && time % 5.6 > 5.44) {
      ctx.fillStyle = '#dcab76'
      ctx.fillRect(187, 603, 19, 15)
      ctx.fillStyle = '#532c24'
      ctx.fill(wink)
    }
    return time - lastDrink
  }
  return { prepare, draw, touch, deliver }
}
