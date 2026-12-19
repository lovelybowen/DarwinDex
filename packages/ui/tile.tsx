import type { ReactNode } from 'react'
import { rarity, type Tier } from './rarity'
import s from './tile.module.css'

export function Tile({
  name,
  cover,
  english,
  tier,
  copies,
  unread,
}: {
  name?: string
  cover: ReactNode
  english: boolean
  tier: Tier
  copies?: string
  unread?: boolean
}) {
  const label = rarity(tier, english)
  return (
    <>
      <span className={s.image}>
        {cover}
        {unread && <b>NEW</b>}
        {copies && <span>{copies}</span>}
      </span>
      <span className={s.name}>{copies && name ? name : '???'}</span>
      <span className={s.badge} style={{ backgroundColor: label.backgroundColor }}>
        {label.label}
      </span>
    </>
  )
}
const shapes = {
  fish: 'M4 46Q26 12 67 36L92 21 87 46 93 70 67 56Q29 81 4 46ZM24 42h5v5h-5Z',
  bird: 'M5 70L32 51 18 15Q37 22 54 43Q66 22 79 34L96 40 80 44Q77 66 54 70L21 82 32 66Z',
  butterfly:
    'M46 42Q26 8 6 15Q0 47 30 53Q8 62 28 82Q40 89 47 62L50 84 53 62Q60 88 77 81Q93 63 71 53Q99 49 94 15Q71 8 54 42L54 32 64 19 61 17 50 29 39 17 36 19 46 32Z',
  quadruped:
    'M22 57Q13 34 6 49L10 55Q20 51 16 66L9 83H23L34 64 57 66 59 83H71L74 55 94 48 90 39 80 37 67 12 53 45Z',
  turtle:
    'M5 62L13 59Q11 27 42 23Q71 17 80 57Q90 34 97 51L92 63H81L74 77 64 75 61 66H35L31 79H20L21 65Z',
  animal:
    'M9 61Q3 47 18 51L32 49Q2 3 28 4L43 34Q43 0 61 3Q72 5 57 41Q80 33 83 51Q87 66 69 67L85 81H33Q21 82 18 67Z',
  spider:
    'M34 43Q32 32 46 29L42 16 49 25 59 14 56 29Q71 34 66 43L90 14 95 21 72 47 96 66 93 72 68 57 82 87 77 90 58 67Q48 87 35 66L20 89 15 86 31 55 5 72 2 66 27 46 4 21 9 14Z',
  frog: 'M8 68Q3 46 31 40L49 21Q57 18 69 29L86 27 92 35 80 42 74 66 85 81H65L61 72H40L38 81H8L20 71Z',
}

export function Silhouette({ shape }: { shape: keyof typeof shapes }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path fillRule="evenodd" fill="currentColor" d={shapes[shape]} />
    </svg>
  )
}
