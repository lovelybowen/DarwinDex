import type { ReactNode } from 'react'
import s from './range.module.css'
export function RangeLayer({
  range,
  children,
}: {
  range?: { geometry: { coordinates: number[][][][] } } | null
  children?: ReactNode
}) {
  return (
    <span className={s.world}>
      {range && (
        <svg aria-hidden viewBox="-180 -90 360 180" className={s.overlay} shapeRendering="crispEdges">
          {range.geometry.coordinates.map((polygon, i) => (
            <path
              key={i}
              fillRule="evenodd"
              d={polygon
                .map((ring) => 'M' + ring.map(([x, y]) => x + ',' + -y!).join(' ') + 'Z')
                .join('')}
            />
          ))}
        </svg>
      )}
      {children}
    </span>
  )
}
