import type { ReactNode, Ref } from 'react'
import { axes, overall } from './stats'
import { rarity } from './rarity'
import type { Poster } from './poster'
import s from './card.module.css'

function Radar({ stats }: { stats: number[] }) {
  const ovr = overall(stats)
  function point(i: number, r: number) {
    const angle = (i * Math.PI) / 3
    return [70 + Math.sin(angle) * r, 65 - Math.cos(angle) * r] as const
  }
  function polygon(radius: number, values?: number[]) {
    return axes.map((_, i) => point(i, (radius * (values?.[i] ?? 100)) / 100).join(',')).join(' ')
  }
  return (
    <div className={s.radar}>
      <b>OVR {ovr}</b>
      <svg
        viewBox="0 0 140 130"
        role="img"
        aria-label={axes.map((axis, i) => axis + ' ' + stats[i]).join(', ')}
      >
        <g stroke="var(--field-border)" fill="none">
          {[14, 28, 42].map((r) => (
            <polygon key={r} points={polygon(r)} />
          ))}
          {axes.map((axis, i) => (
            <line key={axis} x1="70" y1="65" x2={point(i, 42)[0]} y2={point(i, 42)[1]} />
          ))}
        </g>
        <polygon
          points={polygon(42, stats)}
          fill="var(--function-top)"
          fillOpacity=".45"
          stroke="var(--info)"
          strokeWidth="1.5"
        />
        {axes.map((axis, i) => {
          const [x, y] = point(i, 57)
          return (
            <text key={axis} x={x} y={y + 4} textAnchor="middle">
              {axis} {stats[i]}
            </text>
          )
        })}
      </svg>
    </div>
  )
}

export function CardIcon({
  kind,
}: {
  kind: 'art' | 'camera' | 'save' | 'preview' | 'discard' | 'bulb'
}) {
  const paths = {
    art: 'M8 1h4v5h3v2h4v4h-4v2h-3v5H8v-5H5v-2H1V8h4V6h3z',
    camera:
      'M0 6h2V4h4V2h8v2h4v2h2v10h-2v2H2v-2H0zM7 6h6v2h2v6h-2v2H7v-2H5V8h2zM9 8h2v2h2v2h-2v2H9v-2H7v-2h2zM16 6h2v2h-2z',
    save: 'M2 2h13v2h2v2h2v12H2zM6 3v5h8V3zM6 12v5h9v-5z',
    preview:
      'M0 8h2V6h2V4h3V2h6v2h3v2h2v2h2v4h-2v2h-2v2h-3v2H7v-2H4v-2H2v-2H0zM2 8v4h2v2h3v2h6v-2h3v-2h2V8h-2V6h-3V4H7v2H4v2zM6 8h2V6h4v2h2v4h-2v2H8v-2H6zM8 8h2v2H8z',
    discard: 'M2 2h4v3h3v3h2V5h3V2h4v4h-3v3h-2v2h2v3h3v4h-4v-3h-3v-3H9v3H6v3H2v-4h3v-3h2V9H5V6H2z',
    bulb: 'M7 2h6v2h2v2h2v5h-2v2h-2v2H7v-2H5v-2H3V6h2V4h2zM7 17h6v2H7zM0 6h2v2H0zM18 6h2v2h-2zM9 0h2v1H9z',
  }
  return (
    <svg
      className={s.icon}
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <path fillRule="evenodd" d={paths[kind]} />
    </svg>
  )
}

export function CardFace({
  data,
  introduction,
  guide,
  disclosure,
  count,
  children,
  collectedInPlace,
  onOpen,
  onIllustrated,
}: {
  data: Omit<Poster, 'art'> & { art?: string }
  introduction: string
  guide: ReactNode
  disclosure?: { expanded: boolean; trigger: Ref<HTMLButtonElement>; toggle: () => void }
  count?: string
  children?: ReactNode
  collectedInPlace?: boolean
  onOpen?: (panel: 'art' | 'photo') => void
  onIllustrated?: () => void
}) {
  const { english, name, art, traits, stats, nickname, date, scientificName, fact } = data
  const tr = (zh: string, en: string) => (english ? en : zh)
  const picture = tr('像素插画', 'PIXEL ART')
  const tier = rarity(data.tier, english)
  const by = data.by
  return (
    <div className={s.page} data-collected-in-place={collectedInPlace}>
      <button disabled={!onOpen} className={s.art} onClick={() => onOpen?.('art')} aria-label={picture}>
        <img src={art} alt={name} onLoad={onIllustrated} />
      </button>
      <button disabled={!onOpen} className={s.original} onClick={() => onOpen?.('photo')}>
        <CardIcon kind="camera" />
        {tr('查看原图', 'View original photo')}
      </button>
      <article className={s.details}>
        <div className={s.names}>
          <div>
            <h1>{name}</h1>
            <i>{scientificName}</i>
          </div>
          <b className={s.badge} style={{ backgroundColor: tier.backgroundColor }}>
            {tier.label}
          </b>
        </div>
        <div className={s.columns}>
          <div>
            <div className={s.traits}>
              <CardIcon kind="art" />
              {traits}
            </div>
            {introduction}
          </div>
          <Radar stats={stats} />
        </div>
        <button
          ref={disclosure?.trigger}
          disabled={!disclosure}
          className={s.fact}
          aria-expanded={disclosure?.expanded}
          onClick={disclosure?.toggle}
        >
          <CardIcon kind="bulb" />
          <span>
            {fact}
            {!disclosure?.expanded && guide}
          </span>
        </button>
        {children}
        <div className={s.credit}>
          <div>
            {by} <bdi>{nickname}</bdi>
          </div>
          <time>{date}</time>
          {count && <span className={s.count}>{count}</span>}
        </div>
      </article>
    </div>
  )
}
