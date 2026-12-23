import { RangeLayer } from '@darwindex/ui/range'
import { memo, useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { useMapGestures } from './use-map-gestures'
import s from './species-map.module.css'

type Layers = Pick<components['schemas']['PendingCard'], 'range' | 'discovery'>
type Point = NonNullable<Layers['discovery']>

// Equirectangular, like the offline land image. The marker never enters the path.
function Geography({
  range,
  discovery,
  showPlace,
  label,
}: Layers & {
  showPlace?: () => void
  label: string
}) {
  return (
    <RangeLayer range={range}>
      {discovery && <Marker discovery={discovery} label={label} showPlace={showPlace} />}
    </RangeLayer>
  )
}

function Marker({
  discovery,
  showPlace,
  label,
}: {
  discovery: Point
  showPlace?: () => void
  label: string
}) {
  const left = ((discovery.longitude + 180) / 360) * 100 + '%'
  const top = ((90 - discovery.latitude) / 180) * 100 + '%'
  // Flip the pin at high latitudes so its tip stays on the fix, even at the pole.
  const north = discovery.latitude > 48
  const pin = (
    <svg viewBox="0 0 20 24" aria-hidden shapeRendering="crispEdges">
      <path
        fill="var(--edge)"
        d="M4 0h12v2h2v2h2v9h-2v3h-2v2h-2v3h-2v3H8v-3H6v-3H4v-2H2v-3H0V4h2V2h2z"
      />
      <path
        fill="var(--gold)"
        fillRule="evenodd"
        d="M5 2h10v2h3v8h-2v3h-2v2h-2v3H8v-3H6v-2H4v-3H2V4h3zM7 6v5h6V6z"
      />
    </svg>
  )
  return (
    <>
      <span
        className={s.pin}
        data-north={north}
        style={{ left: 'clamp(11px, ' + left + ', 100% - 11px)', top }}
      >
        {pin}
      </span>
      {showPlace && (
        <button
          type="button"
          className={s.marker}
          aria-label={label}
          onClick={showPlace}
          style={{
            left: 'clamp(0px, calc(' + left + ' - 22px), 100% - var(--tap-min))',
            top: 'clamp(0px, calc(' + top + ' - ' + (north ? 10 : 34) + 'px), 100% - var(--tap-min))',
          }}
        />
      )}
    </>
  )
}

// Use a fixed same-origin asset, independent of the point. Never ask a geocoder.
function Place({ point, english }: { point: Point; english: boolean }) {
  const label = useRef<HTMLSpanElement>(null)
  const [name, setName] = useState<string>()
  useEffect(() => {
    if (name) label.current?.scrollIntoView({ block: 'nearest' })
  }, [name])
  useEffect(() => {
    const controller = new AbortController()
    async function resolve() {
      const response = await fetch('/regions.json', {
        credentials: 'omit',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      })
      if (!response.ok) return
      const regions: Record<string, string> = await response.json()
      const ctx = document.createElement('canvas').getContext('2d')
      if (!ctx || controller.signal.aborted) return
      const code = Object.keys(regions).find((key) =>
        ctx.isPointInPath(
          new Path2D(regions[key]),
          point.longitude * 100,
          point.latitude * 100,
          'evenodd',
        ),
      )
      if (code) return new Intl.DisplayNames(english ? 'en' : 'zh-CN', { type: 'region' }).of(code)
    }
    void resolve()
      .catch(() => undefined)
      .then((result) => {
        if (!controller.signal.aborted)
          setName(result ?? (english ? 'Place name unavailable' : '暂无地点名称'))
      })
    return () => controller.abort()
  }, [point, english])
  return (
    <span ref={label} role="status">
      {name ?? '…'}
    </span>
  )
}

// A running pending-card countdown should not rebuild the geometry.
export const SpeciesMap = memo(function SpeciesMap({
  range,
  discovery,
  english,
}: Layers & { english: boolean }) {
  const opener = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [place, setPlace] = useState(false)
  const { chart, moved, handlers } = useMapGestures(expanded, discovery?.longitude, discovery?.latitude)
  function toggle() {
    setExpanded(!expanded)
    setPlace(false)
    opener.current?.focus({ preventScroll: true })
  }
  const tr = (zh: string, en: string) => (english ? en : zh)
  const lang = english ? 'en' : 'zh'
  const species = tr('物种分布', 'Species range')
  const personal = tr('你的发现', 'Your discovery')
  const legend = (
    <span className={s.legend}>
      {range && <span>■ {species}</span>}
      {discovery && (
        <span className={s.gold}>
          ◆ {personal}
          {place && (
            <>
              {' '}
              · <Place point={discovery} english={english} />
            </>
          )}
        </span>
      )}
    </span>
  )
  const attribution =
    range &&
    [range.properties.source[lang], range.properties.precision[lang]].filter(Boolean).join(' · ')
  const source = attribution && <span className={s.note}>{attribution}</span>
  return (
    <>
      <div
        className={s.frame}
        data-expanded={expanded}
        {...handlers}
        onTouchStart={(e) => {
          if (expanded) e.stopPropagation()
        }}
        onTouchEnd={(e) => {
          if (!expanded) return
          e.stopPropagation()
          // Some touch browsers omit click after a pinch. Handle a stationary tap
          // once here and suppress the compatibility click.
          if (!moved.current && !e.touches.length && e.target instanceof HTMLButtonElement) {
            if (e.cancelable) e.preventDefault()
            e.target.click()
          }
        }}
        onClickCapture={(e) => {
          if (e.detail && moved.current) e.stopPropagation()
        }}
        onKeyDown={(e) => {
          if (expanded && e.key === 'Escape') toggle()
        }}
      >
        <button
          type="button"
          ref={opener}
          className={s.zoom}
          aria-expanded={expanded}
          aria-label={expanded ? tr('还原地图', 'Reset map') : tr('放大地图', 'Enlarge map')}
          onClick={toggle}
        />
        <div className={s.chart} ref={chart}>
          <Geography
            range={range}
            discovery={discovery}
            label={personal}
            showPlace={expanded ? () => setPlace(!place) : undefined}
          />
        </div>
      </div>
      {legend}
      {source}
    </>
  )
})
