import type { CSSProperties } from 'react'
import s from './motion.module.css'

function Wing() {
  return (
    <svg viewBox="0 0 17 24" shapeRendering="crispEdges">
      <path fill="#081b39" d="M0 0h6v2h4v2h3v3h2v4h2v10h-3v2H7v-2H5v-6h2v-2H4v-2H2V8H0z" />
      <path fill="#117bd6" d="M2 2h4v2h4v2h2v3h2v4H9v-2H6V9H4V7H2zM8 15h7v4h-3v2H8z" />
      <path fill="#5deaff" d="M4 4h3v2h3v2h2v3H9V9H6V7H4zM9 16h4v2H9z" />
      <path fill="#fffacf" d="M1 1h2v2H1zM2 7h2v2H2zM7 18h2v2H7z" />
    </svg>
  )
}

export function Butterfly() {
  return (
    <span aria-hidden="true" className={s.flight}>
      <span className={s.butterfly}>
        <Wing />
        <Wing />
      </span>
    </span>
  )
}

export function Sparkles({ burst = false }: { burst?: boolean }) {
  return (
    <span aria-hidden="true" className={burst ? s.burst : s.pollen}>
      {Array.from({ length: burst ? 16 : 22 }, (_, i) => (
        <i
          key={i}
          style={
            {
              '--x': ((i * 37 + 5) % 100) + '%',
              '--y': ((i * 53 + 7) % 100) + '%',
              '--delay': -(i * 0.61) + 's',
              '--angle': i * 22.5 + 'deg',
              '--radius': (i % 2 ? 54 : 66) + 'cqw',
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}
