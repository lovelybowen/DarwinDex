import { SpeciesMap } from './species-map'
import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { useProfile } from './profile-client'
import { playerApi as api } from './_features/auth'
import { Guide, type GuideData } from './guide'
import { Handheld } from './_ui/handheld'
import { ControlPanel, StatusDisplay } from './_ui/navigation'
import s from './pending-card.module.css'

type Card = components['schemas']['PendingCard']
export type PendingSlot = { id: string; instanceId: string }
type PhotoAccess = { playerId: string; signIn: () => void; pending?: PendingSlot }
export const tiers = {
  common: ['普通', 'COMMON', 'muted'],
  uncommon: ['不常见', 'UNCOMMON', 'primary-top'],
  rare: ['稀有', 'RARE', 'info'],
  epic: ['史诗', 'EPIC', 'violet'],
  legendary: ['传说', 'LEGENDARY', 'gold'],
} as const

function Radar({ stats }: { stats: number[] }) {
  const axes = ['HP', 'PWR', 'DEF', 'MOB', 'INT', 'STL']
  const ovr = Math.round(stats.reduce((sum, n) => sum + n, 0) / 6)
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

export function useAsset(asset: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(asset)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [asset])
  return url
}

export function CardIcon({
  kind,
}: {
  kind: 'art' | 'camera' | 'save' | 'back' | 'card' | 'discard' | 'bulb'
}) {
  const paths = {
    art: 'M8 1h4v5h3v2h4v4h-4v2h-3v5H8v-5H5v-2H1V8h4V6h3z',
    camera: 'M2 5h5V3h6v2h5v12H2zM6 8v6h8V8z',
    save: 'M2 2h13v2h2v2h2v12H2zM6 3v5h8V3zM6 12v5h9v-5z',
    back: 'M8 2h3v5h8v6h-8v5H8v-2H6v-2H4v-2H2V8h2V6h2V4h2z',
    card: 'M3 1h14v18H3zM5 3v9h10V3zM5 14v2h10v-2z',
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

export function CardContent({
  card,
  english,
  identification,
  art,
  playerId,
  signIn,
  pending,
  copies,
  onIllustrated,
}: {
  card: Card | components['schemas']['DexCard']
  english: boolean
  identification: GuideData['identification']
  art: string | undefined
  copies?: number
  onIllustrated?: () => void
} & PhotoAccess) {
  const { data: credit } = useProfile({ playerId, signIn }, { initial: false })
  const lang = english ? 'en' : 'zh'
  const tr = (zh: string, en: string) => (english ? en : zh)
  const name = identification.commonName[lang]
  const traits = identification.traits.map((label) => label[lang]).join(tr('、', ', '))
  const date = new Date(card.foundOn).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  const by = tr('发现者', 'Found by')
  const nickname = credit?.nickname ?? card.nickname
  const count = copies
    ? tr(
        '已收藏 ' + copies + '\u00a0次',
        copies === 1 ? 'Collected once' : 'Collected ' + copies + ' times',
      )
    : ''
  const dialog = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<'art' | 'photo' | 'guide' | null>(null)
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal()
  }, [panel])
  const close = () => dialog.current?.close()
  const original = panel === 'photo'
  const picture = tr('像素插画', 'PIXEL ART')
  const source = tr('原照', 'ORIGINAL')
  return (
    <>
      <div className={s.page}>
        <button className={s.art} onClick={() => setPanel('art')} aria-label={picture}>
          <img src={art} alt={name} onLoad={onIllustrated} />
        </button>
        <button className={s.original} onClick={() => setPanel('photo')}>
          <CardIcon kind="camera" />
          {tr('查看原照', 'View original photo')}
        </button>
        <article className={s.details}>
          <div className={s.names}>
            <div>
              <h1>{name}</h1>
              <i>{identification.scientificName}</i>
            </div>
            <b className={s.badge} style={{ backgroundColor: 'var(--' + tiers[card.rarity][2] + ')' }}>
              {tiers[card.rarity][english ? 1 : 0]}
            </b>
          </div>
          <div className={s.columns}>
            <div>
              <div className={s.traits}>
                <CardIcon kind="art" />
                {traits}
              </div>
              {card.introduction[lang]}
            </div>
            <Radar stats={card.stats} />
          </div>
          <button className={s.fact} onClick={() => setPanel('guide')}>
            <CardIcon kind="bulb" />
            <span>
              {card.fact[lang]}　<u>{tr('请林博士讲解', 'Ask Dr. Lin')}</u>
            </span>
          </button>
          {(card.range || card.discovery) && (
            <SpeciesMap
              key={card.id}
              english={english}
              art={art}
              name={name}
              scientificName={identification.scientificName}
              range={card.range}
              discovery={card.discovery}
              date={date}
              credit={[by + ' ' + nickname, date, count].filter(Boolean).join(' · ')}
            />
          )}
          <div className={s.credit}>
            {by} <span>{nickname}</span>
            <br />
            {date}
            {count && <span className={s.count}>{count}</span>}
          </div>
        </article>
        <p id="pending-actions" className={s.note}>
          {copies
            ? tr('分享暂不可用。', 'Sharing is unavailable.')
            : tr('卡面预览暂不可用。', 'Card preview is unavailable.')}
        </p>
      </div>
      <dialog
        className={panel === 'guide' ? s.modal : s.viewer}
        ref={dialog}
        onClose={() => setPanel(null)}
        aria-label={panel === 'guide' ? tr('林博士', 'Dr. Lin') : original ? source : picture}
      >
        {panel === 'guide' ? (
          <>
            <img className={s.thumbnail} src={art} alt={name} />
            <Guide
              introduction={false}
              english={english}
              guide={{ id: card.id, closed: false, identification }}
              toggle={close}
            />
          </>
        ) : (
          panel && (
            <Handheld
              english={english}
              title={original ? source : picture}
              secondary={
                <ControlPanel>
                  <button data-key="side" aria-pressed={!original} onClick={() => setPanel('art')}>
                    <CardIcon kind="art" />
                    {picture}
                  </button>
                  <StatusDisplay>
                    {tr('查看', 'VIEW')}
                    <strong>{original ? '2/2' : '1/2'}</strong>
                  </StatusDisplay>
                  <button data-key="side" aria-pressed={original} onClick={() => setPanel('photo')}>
                    <CardIcon kind="camera" />
                    {source}
                  </button>
                </ControlPanel>
              }
              primary={
                <button data-key="neutral" onClick={close}>
                  <CardIcon kind="back" />
                  {tr('返回卡片', 'BACK TO CARD')}
                </button>
              }
            >
              <div className={s.slide}>
                <div>
                  <b>{name}</b>
                  <span>{date}</span>
                </div>
                {original ? (
                  <Original
                    playerId={playerId}
                    pending={pending}
                    cardId={card.id}
                    name={name}
                    signIn={signIn}
                    english={english}
                  />
                ) : (
                  <img src={art} alt={name} />
                )}
                <p>{traits}</p>
              </div>
            </Handheld>
          )
        )}
      </dialog>
    </>
  )
}

// Mount only inside the original-photo slide. Every revisit must recheck
// access, including when switching directly from a previously viewed image.
function Original({
  playerId,
  cardId,
  pending,
  name,
  signIn,
  english,
}: PhotoAccess & { english: boolean; cardId: string; name: string }) {
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [revision, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    let timer: number | undefined
    function release() {
      controller.abort()
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
    function unavailable() {
      release()
      setSrc(undefined)
      setFailed(true)
    }
    async function read(verify?: '1') {
      const header = { 'x-player-id': playerId }
      const options = {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(verify ? 5000 : 20000)]),
        parseAs: 'blob' as const,
      }
      const active =
        pending &&
        (await api.GET('/v1/player/observations/{id}/photo', {
          ...options,
          params: {
            header,
            path: { id: pending.id },
            query: { instanceId: pending.instanceId, verify },
          },
        }))
      // Only the same card can replace a released pending observation.
      const result =
        active && active.error?.code !== 'not_found'
          ? active
          : await api.GET('/v1/player/cards/{id}/original', {
              ...options,
              params: { header, path: { id: cardId }, query: { verify } },
            })
      if (controller.signal.aborted) return
      if (result.error?.code === 'forbidden' || result.error?.code === 'unauthorized') {
        release()
        setSrc(undefined)
        return signIn()
      }
      if (!result.response.ok) return unavailable()
      if (!verify) {
        if (!result.data) return unavailable()
        url = URL.createObjectURL(result.data)
        const image = new Image()
        image.src = url
        await image.decode()
        if (controller.signal.aborted) return
        setSrc(url)
      }
      // A foreground tab can outlive a card or session. Keep the image only
      // while checks succeed. The permission check returns no image bytes.
      timer = window.setTimeout(() => void check('1'), 10000)
    }
    async function check(verify?: '1') {
      try {
        await read(verify)
      } catch {
        if (!controller.signal.aborted) unavailable()
      }
    }
    void check()
    window.addEventListener('offline', unavailable)
    return () => {
      window.removeEventListener('offline', unavailable)
      release()
    }
  }, [playerId, cardId, revision, signIn, pending])
  if (src) return <img src={src} alt={name} />
  if (failed)
    return (
      <button
        type="button"
        className={s.retryPhoto}
        onClick={() => {
          setFailed(false)
          retry((n) => n + 1)
        }}
      >
        {english ? 'Original unavailable. Retry' : '无法读取原照，点此重试'}
      </button>
    )
  return <p role="status">{english ? 'Loading original…' : '正在读取原照…'}</p>
}
