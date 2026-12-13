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

export function Current({ initial, english }: { initial: Discovery; english: boolean }) {
  const [entry, setEntry] = useState(initial)
  const [image, setImage] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let waiting = true
    let timer: number | undefined
    let url: string | undefined
    let namedAt = initial.card ? 0 : Infinity
    async function refresh() {
      if (document.hidden || signal.aborted || !waiting) return
      waiting = false
      try {
        const next = initial.card ? initial : await progress(initial.id, signal)
        if (signal.aborted) return
        if (next.species && namedAt === Infinity) namedAt = Date.now()
        setEntry(next)
        setFailed(false)
        if (next.card) {
          const blob = await artwork(next.card.id, signal)
          if (signal.aborted) return
          url = URL.createObjectURL(blob)
          // Even a cached result must show the name first on the capture screen.
          timer = window.setTimeout(() => setImage(url), Math.max(0, namedAt + 1400 - Date.now()))
          return
        }
        if (next.stage === 'review' || next.stage === 'stopped') return
      } catch {
        if (signal.aborted) return
        setFailed(true)
      }
      waiting = true
      timer = window.setTimeout(refresh, 900)
    }
    const resume = () => {
      if (!document.hidden && waiting) {
        window.clearTimeout(timer)
        timer = undefined
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', resume)
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      if (url) URL.revokeObjectURL(url)
    }
  }, [initial])
  const { species, card } = entry
  const name = english ? species?.en : species?.zh
  if (image && species && card)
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
          <strong>
            {english ? 'Observation' : '观察'} #{entry.id.slice(0, 8)}
          </strong>
          <span>{status(card ? 'drawing' : entry.stage, english)}</span>
          <time dateTime={entry.receivedAt}>
            {new Date(entry.receivedAt).toLocaleString(english ? 'en-GB' : 'zh-CN')}
          </time>
        </li>
      </ol>
      <p className={s.guide}>
        {failed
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

export function Collection({
  guide,
  english,
  onSelect,
}: {
  guide: boolean
  english: boolean
  onSelect: (entry: Discovery) => void
}) {
  const [entries, setEntries] = useState<Discovery[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    async function load() {
      if (document.hidden) return
      try {
        const items = await journal()
        if (active) {
          setEntries(items)
          setFailed(false)
        }
      } catch {
        if (active) setFailed(true)
      }
    }
    void load()
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', load)
    }
  }, [])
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
            {!guide && (
              <strong>
                {english ? 'Observation' : '观察'} #{entry.id.slice(0, 8)}
              </strong>
            )}
            <span>{status(entry.stage, english)}</span>
            {entry.species && (
              <div className={s.names}>
                <strong>{english ? entry.species.en : entry.species.zh}</strong>
                <i>{entry.species.scientificName}</i>
              </div>
            )}
            {!guide && (
              <time dateTime={entry.receivedAt}>
                {new Date(entry.receivedAt).toLocaleString(english ? 'en-GB' : 'zh-CN')}
              </time>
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
