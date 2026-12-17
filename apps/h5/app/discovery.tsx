import { useEffect, useState } from 'react'
import { artwork, journal, progress, type Discovery } from './observations'
import s from './capture.module.css'

function status(stage: Discovery['stage'], english: boolean) {
  const labels = {
    queued: ['排队中', 'Queued'],
    recognizing: ['识别中', 'Identifying'],
    drawing: ['绘制个体卡中', 'Drawing your card'],
    ready: ['个体卡已完成', 'Card ready'],
    review: ['结果待核对', 'Awaiting review'],
    stopped: ['未成卡', 'No card issued'],
  }
  return labels[stage][english ? 1 : 0]
}

function ObservationSummary({ entry, english }: { entry: Discovery; english: boolean }) {
  return (
    <>
      <strong>
        {english ? 'Observation' : '观察'} #{entry.id.slice(0, 8)}
      </strong>
      <span>{status(entry.stage, english)}</span>
      <time dateTime={entry.receivedAt}>
        {new Date(entry.receivedAt).toLocaleString(english ? 'en-GB' : 'zh-CN')}
      </time>
    </>
  )
}

function useProgress(initial: Discovery) {
  const [entry, setEntry] = useState(initial)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (initial.card) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    let polling = false
    async function refresh() {
      if (document.hidden || polling || signal.aborted) return
      polling = true
      window.clearTimeout(timer)
      try {
        const next = await progress(initial.id, signal)
        if (signal.aborted) return
        setEntry(next)
        setFailed(false)
        if (next.card || next.stage === 'review' || next.stage === 'stopped') return
      } catch {
        if (signal.aborted) return
        setFailed(true)
      }
      polling = false
      timer = window.setTimeout(refresh, 900)
    }
    document.addEventListener('visibilitychange', refresh)
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [initial])
  return { entry, failed }
}

export function CurrentDiscovery({ initial, english }: { initial: Discovery; english: boolean }) {
  const { entry, failed } = useProgress(initial)
  const [image, setImage] = useState<string>()
  const [imageFailed, setImageFailed] = useState(false)
  const [showCard, setShowCard] = useState(Boolean(initial.card))
  const cardId = entry.card?.id
  const identified = !!entry.species
  useEffect(() => {
    if (!identified || showCard) return
    const timer = window.setTimeout(() => setShowCard(true), 1400)
    return () => window.clearTimeout(timer)
  }, [identified, showCard])
  useEffect(() => {
    if (!cardId) return
    const controller = new AbortController()
    let url: string | undefined
    let timer: number | undefined
    async function load(id: string) {
      try {
        const blob = await artwork(id, controller.signal)
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setImage(url)
        setImageFailed(false)
      } catch {
        if (controller.signal.aborted) return
        setImageFailed(true)
        timer = window.setTimeout(() => load(id), 2000)
      }
    }
    void load(cardId)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [cardId])
  useEffect(() => {
    if (showCard && image && cardId) markSeen(cardId)
  }, [showCard, image, cardId])
  const { species, card } = entry
  const name = english ? species?.en : species?.zh
  if (showCard && image && species && card)
    return (
      <section className={s.card}>
        <div className={s.names}>
          <h1>{name}</h1>
          <i>{species.scientificName}</i>
        </div>
        <img src={image} alt={english ? name + ' illustration' : name + '个体插画'} />
        <div className={s.details}>
          <strong>{english ? species.traitEn : species.traitZh}</strong>
          <time dateTime={card.issuedAt}>
            {new Date(card.issuedAt).toLocaleDateString(english ? 'en-GB' : 'zh-CN', {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            })}
          </time>
        </div>
        <small>{english ? 'D sample · Rarity locked' : 'D 版样卡 · 稀有度未开放'}</small>
      </section>
    )
  return (
    <section className={s.journal} aria-live="polite">
      <h1>{name ?? (english ? 'Observation saved' : '观察已保存')}</h1>
      {species && <i>{species.scientificName}</i>}
      <ol>
        <li>
          <ObservationSummary entry={entry} english={english} />
        </li>
      </ol>
      <p className={s.guide}>
        {imageFailed
          ? english
            ? 'Illustration unavailable. Retrying…'
            : '插画加载失败，正在重试。'
          : failed
            ? english
              ? 'Connection lost. Retrying…'
              : '连接中断，正在重试。'
            : english
              ? 'Saved. Find this observation in your private journal.'
              : '已保存，可在私有日志找回。'}
      </p>
    </section>
  )
}

function markSeen(id: string) {
  try {
    sessionStorage.setItem('seen:' + id, '1')
  } catch {
    /* Storage may be disabled. */
  }
}
function unseen({ card }: Discovery) {
  if (!card) return false
  try {
    return !sessionStorage.getItem('seen:' + card.id)
  } catch {
    return true
  }
}

// Only refresh the journal at low frequency while another observation is pending.
export function useJournal(open: boolean, current?: string) {
  const [entries, setEntries] = useState<Discovery[]>()
  const [failed, setFailed] = useState(false)
  const [unread, setUnread] = useState(false)
  useEffect(() => {
    let active = true
    let loading = false
    let timer: number | undefined
    async function load() {
      if (document.hidden || loading) return
      loading = true
      window.clearTimeout(timer)
      try {
        const items = await journal()
        if (!active) return
        if (open) {
          for (const item of items) if (item.card) markSeen(item.card.id)
        }
        setUnread(!open && items.some((item) => item.id !== current && unseen(item)))
        setEntries(items)
        setFailed(false)
        if (
          !items.some(
            (item) => item.id !== current && ['queued', 'recognizing', 'drawing'].includes(item.stage),
          )
        )
          return
      } catch {
        if (!active) return
        setFailed(true)
      } finally {
        loading = false
      }
      timer = window.setTimeout(load, 5000)
    }
    void load()
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [open, current])
  return { entries, failed, unread }
}

export function Collection({
  guide,
  english,
  onSelect,
  history: { entries, failed },
}: {
  guide: boolean
  english: boolean
  onSelect: (entry: Discovery) => void
  history: ReturnType<typeof useJournal>
}) {
  const cards = new Map<string, Discovery>()
  for (const entry of entries ?? []) {
    if (entry.card && entry.species && !cards.has(entry.species.id)) cards.set(entry.species.id, entry)
  }
  const rows = guide ? [...cards.values()] : entries
  return (
    <section className={s.journal}>
      <h1>{guide ? (english ? 'Field guide' : '图鉴') : english ? 'Private journal' : '私有日志'}</h1>
      {failed ? (
        <p role="alert">{english ? 'Could not load. Try again.' : '加载失败，请重试。'}</p>
      ) : !entries ? (
        <p>{english ? 'Loading…' : '加载中…'}</p>
      ) : (
        !rows?.length && <p>{english ? 'Nothing here yet.' : '还没有记录。'}</p>
      )}
      <ol>
        {rows?.map((entry) => (
          <li key={entry.id}>
            {!guide && <ObservationSummary entry={entry} english={english} />}
            {entry.species && (
              <div className={s.names}>
                <strong>{english ? entry.species.en : entry.species.zh}</strong>
                <i>{entry.species.scientificName}</i>
              </div>
            )}
            <button onClick={() => onSelect(entry)}>
              {entry.card
                ? english
                  ? 'View card'
                  : '查看个体卡'
                : english
                  ? 'View progress'
                  : '查看进度'}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
