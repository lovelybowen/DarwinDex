import type { CardAction } from './collection-client'
import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Icon as KeyIcon } from './viewfinder'
import { Guide, type GuideData } from './guide'
import { DiscardDialog } from './discard-dialog'
import { Handheld } from './handheld'
import scanner from './scanner.module.css'
import s from './pending-card.module.css'

type Card = components['schemas']['PendingCard']
export type PendingView = {
  kind: 'pending'
  id: string
  card: Card
  identification: GuideData['identification']
  art: Blob
  photo: Blob
  fetchedAt: number
}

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

function useCountdown(view: PendingView) {
  const { expiresAt, serverTime } = view.card
  const seconds = () =>
    Math.max(
      0,
      Math.ceil(
        (Date.parse(expiresAt) - Date.parse(serverTime) - (performance.now() - view.fetchedAt)) / 1000,
      ),
    )
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const timer = setInterval(() => setLeft(seconds()), 500)
    return () => clearInterval(timer)
  }, [view])
  return left
}

function Countdown({ left, english }: { left: number; english: boolean }) {
  const clock = [Math.floor(left / 60), left % 60].map((n) => String(n).padStart(2, '0')).join(':')
  return (
    <div className={s.countdown}>
      {left
        ? english
          ? 'Auto-save to Dex in ' + clock
          : '自动入鉴倒计时 ' + clock
        : english
          ? 'Checking collection…'
          : '正在核对入鉴结果…'}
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

function Icon({ kind }: { kind: 'art' | 'camera' | 'save' | 'back' | 'card' | 'discard' | 'bulb' }) {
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
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" shapeRendering="crispEdges">
      <path fillRule="evenodd" d={paths[kind]} />
    </svg>
  )
}

export function PendingCard({
  view,
  english,
  decide,
  check,
  dex,
  scan,
}: {
  view: PendingView
  english: boolean
  decide: (action: CardAction) => Promise<number | void>
  check: () => Promise<number | null>
  dex: () => void
  scan: () => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [failed, setFailed] = useState<CardAction>()
  const [confirming, setConfirming] = useState(false)
  const left = useCountdown(view)
  const [copies, setCopies] = useState<number>()
  useEffect(() => {
    if ((left && failed !== 'discard') || submitting || copies) return
    let closed = false
    let timer: number | undefined
    async function verify() {
      const result = await check()
      if (closed) return
      if (result) setCopies(result)
      else timer = window.setTimeout(verify, 3000)
    }
    if (!left) void verify()
    else timer = window.setTimeout(verify, 3000)
    return () => {
      closed = true
      clearTimeout(timer)
    }
  }, [left === 0, submitting, copies, check, failed])
  async function submit(action: CardAction) {
    if (submitting || !left) return
    setSubmitting(true)
    setFailed(undefined)
    try {
      const result = await decide(action)
      if (result) setCopies(result)
    } catch {
      setFailed(action)
    } finally {
      setSubmitting(false)
    }
  }
  const { card, identification } = view
  const lang = english ? 'en' : 'zh'
  const tr = (zh: string, en: string) => (english ? en : zh)
  const art = useAsset(view.art)
  const photo = useAsset(view.photo)
  const name = identification.commonName[lang]
  const title = copies ? tr('我的卡片', 'MY CARD') : tr('卡片已生成', 'CARD READY')
  return (
    <Handheld
      english={english}
      title={title}
      secondary={
        copies ? (
          <nav className={scanner.nav}>
            <button data-key="side" onClick={dex} className={scanner.unread}>
              <KeyIcon name="grid" />
              {tr('图鉴', 'DEX')}
            </button>
            <div className={scanner.display}>
              {name}
              <strong>{tr(copies + '\u00a0张卡', copies + (copies === 1 ? ' CARD' : ' CARDS'))}</strong>
            </div>
            <button data-key="side" disabled aria-describedby="pending-actions">
              <KeyIcon name="share" />
              {tr('分享', 'SHARE')}
            </button>
          </nav>
        ) : (
          <>
            <nav className={scanner.nav}>
              <button data-key="side" disabled aria-describedby="pending-actions">
                <Icon kind="card" />
                {tr('卡面', 'CARD')}
              </button>
              <div className={scanner.display} role="status">
                {failed === 'save' ? (
                  <span className={s.failure} role="alert">
                    {tr('保存未确认', 'UNCONFIRMED')}
                  </span>
                ) : (
                  title
                )}
                <strong>100%</strong>
              </div>
              <button
                type="button"
                className={s.discard}
                disabled={submitting || !left}
                onClick={() => setConfirming(true)}
                aria-haspopup="dialog"
              >
                <Icon kind="discard" />
                {tr('丢弃', 'DISCARD')}
              </button>
            </nav>
            <Countdown left={left} english={english} />
          </>
        )
      }
      primary={
        copies ? (
          <button data-key="main" onClick={scan}>
            <KeyIcon name="camera" />
            {tr('再次扫描', 'SCAN AGAIN')}
          </button>
        ) : (
          <button data-key="main" disabled={submitting || !left} onClick={() => void submit('save')}>
            <Icon kind="save" />
            {submitting && !confirming
              ? tr('正在保存…', 'SAVING…')
              : failed === 'save'
                ? tr('重试保存', 'RETRY SAVE')
                : tr('保存到图鉴', 'SAVE TO DEX')}
          </button>
        )
      }
    >
      <CardContent
        english={english}
        card={card}
        identification={identification}
        art={art}
        originalPhoto={<img src={photo} alt={name} />}
        copies={copies}
      />
      {confirming && !copies && (
        <DiscardDialog
          english={english}
          name={name}
          scientificName={identification.scientificName}
          art={art}
          pending={submitting}
          failed={failed === 'discard'}
          expired={!left}
          cancel={() => setConfirming(false)}
          confirm={() => void submit('discard')}
        >
          <Countdown left={left} english={english} />
        </DiscardDialog>
      )}
    </Handheld>
  )
}

export function CardContent({
  card,
  english,
  identification,
  art,
  originalPhoto,
  copies,
  onIllustrated,
}: {
  card: Card | components['schemas']['DexCard']
  english: boolean
  identification: GuideData['identification']
  art: string | undefined
  originalPhoto: React.ReactNode
  copies?: number
  onIllustrated?: () => void
}) {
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
          <Icon kind="camera" />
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
                <Icon kind="art" />
                {traits}
              </div>
              {card.introduction[lang]}
            </div>
            <Radar stats={card.stats} />
          </div>
          <button className={s.fact} onClick={() => setPanel('guide')}>
            <Icon kind="bulb" />
            <span>
              {card.fact[lang]}　<u>{tr('请林博士讲解', 'Ask Dr. Lin')}</u>
            </span>
          </button>
          <div className={s.credit}>
            {tr('发现者', 'Found by')} <span>{card.nickname}</span>
            <br />
            {date}
            {copies && (
              <span className={s.count}>
                {tr(
                  '已收藏 ' + copies + '\u00a0次',
                  copies === 1 ? 'Collected once' : 'Collected ' + copies + ' times',
                )}
              </span>
            )}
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
                <nav className={scanner.nav}>
                  <button data-key="side" aria-pressed={!original} onClick={() => setPanel('art')}>
                    <Icon kind="art" />
                    {picture}
                  </button>
                  <div className={scanner.display}>
                    {tr('查看', 'VIEW')}
                    <strong>{original ? '2/2' : '1/2'}</strong>
                  </div>
                  <button data-key="side" aria-pressed={original} onClick={() => setPanel('photo')}>
                    <Icon kind="camera" />
                    {source}
                  </button>
                </nav>
              }
              primary={
                <button data-key="neutral" onClick={close}>
                  <Icon kind="back" />
                  {tr('返回卡片', 'BACK TO CARD')}
                </button>
              }
            >
              <div className={s.slide}>
                <div>
                  <b>{name}</b>
                  <span>{date}</span>
                </div>
                {original ? originalPhoto : <img src={art} alt={name} />}
                <p>{traits}</p>
              </div>
            </Handheld>
          )
        )}
      </dialog>
    </>
  )
}
