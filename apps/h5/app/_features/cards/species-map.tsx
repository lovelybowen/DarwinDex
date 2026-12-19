import { memo, useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Handheld } from '../../_ui/handheld'
import cardStyles from './card-details.module.css'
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
      {discovery && <Marker discovery={discovery} label={label} showPlace={showPlace} />}
    </span>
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
      <span className={s.pin} data-north={north} style={{ left, top }}>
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
  const [name, setName] = useState<string>()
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
  return <span role="status">{name ?? '…'}</span>
}

// A running pending-card countdown should not rebuild the geometry.
export const SpeciesMap = memo(function SpeciesMap({
  range,
  discovery,
  english,
  art,
  name,
  scientificName,
  date,
  credit,
}: Layers & {
  english: boolean
  art?: string
  name: string
  scientificName: string
  date: string
  credit: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const openedAt = useRef({ width: 0, height: 0 })
  const place = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(false)
  useEffect(() => {
    if (zoom) frame.current?.scrollIntoView({ block: 'nearest' })
  }, [zoom])
  const tr = (zh: string, en: string) => (english ? en : zh)
  const lang = english ? 'en' : 'zh'
  const species = tr('物种分布', 'Species range')
  const personal = tr('你的发现', 'Your discovery')
  const title = tr('地图', 'MAP')
  const legend = (
    <span className={s.legend}>
      {range && <span>■ {species}</span>}
      {discovery && <span className={s.gold}>◆ {personal}</span>}
    </span>
  )
  const source = range && (
    <span className={s.note}>
      {range.properties.source[lang]} · {range.properties.precision[lang]}
    </span>
  )
  function showPlace() {
    place.current?.focus({ preventScroll: true })
    place.current?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <>
      <button
        type="button"
        ref={opener}
        className={s.open}
        aria-label={tr('放大地图', 'Enlarge map')}
        aria-haspopup="dialog"
        onClick={() => {
          openedAt.current = { width: window.innerWidth, height: window.innerHeight }
          setExpanded(true)
          dialog.current?.showModal()
        }}
      >
        <Geography range={range} discovery={discovery} label={personal} />
      </button>
      {legend}
      {source}
      <dialog
        className={cardStyles.viewer}
        ref={dialog}
        aria-label={title}
        onClose={() => {
          opener.current?.focus({ preventScroll: true })
          // Keep the exact reading offset unless the viewport changed under the dialog.
          const { width, height } = openedAt.current
          if (width !== window.innerWidth || height !== window.innerHeight) {
            opener.current?.scrollIntoView({ block: 'nearest' })
          }
          setExpanded(false)
          setZoom(false)
        }}
      >
        {expanded && (
          <Handheld
            english={english}
            title={title}
            primary={
              <button type="button" data-key="neutral" onClick={() => dialog.current?.close()}>
                {tr('返回卡片', 'BACK TO CARD')}
              </button>
            }
          >
            <div className={s.page}>
              <div className={s.mini}>
                <img src={art} alt="" />
                <div>
                  <b>{name}</b>
                  <span>{scientificName}</span>
                </div>
              </div>
              <section className={s.box}>
                <h2>{range ? species : personal}</h2>
                <div ref={frame} className={s.frame}>
                  <div className={s.chart} data-zoom={zoom}>
                    <button
                      type="button"
                      className={s.zoom}
                      aria-label={zoom ? tr('还原地图', 'Reset map') : tr('放大地图', 'Zoom in')}
                      onClick={() => setZoom(!zoom)}
                    />
                    <Geography
                      range={range}
                      discovery={discovery}
                      label={personal}
                      showPlace={showPlace}
                    />
                  </div>
                </div>
                {legend}
                {source ?? (
                  <span className={s.note}>
                    {tr('此物种暂无分布资料。', 'No range data is available for this species.')}
                  </span>
                )}
              </section>
              {discovery ? (
                <section ref={place} tabIndex={-1} className={s.box}>
                  <h2>{personal}</h2>
                  <div className={s.location}>
                    <Place point={discovery} english={english} />
                    <span className={s.gold}>{date}</span>
                  </div>
                  <span className={s.note}>
                    {tr('只有你能看到此标记。', 'Only you can see this marker.')}
                  </span>
                </section>
              ) : (
                <span className={s.note}>
                  {tr('此卡片未记录地点。', 'No location was recorded for this card.')}
                </span>
              )}
              <span className={s.note}>{credit}</span>
            </div>
          </Handheld>
        )}
      </dialog>
    </>
  )
})
