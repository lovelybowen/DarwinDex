import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { api } from './player-session'
import { Handheld } from './handheld'
import { tiers } from './pending-card'
import { Icon } from './viewfinder'
import scanner from './scanner.module.css'
import s from './dex.module.css'

type Page = components['schemas']['DexPage']

// Category silhouettes are public hints. Unlit entries carry no identity or cover.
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

function Cover({ id, playerId }: { id: string; playerId: string }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    async function read() {
      const { data } = await api.GET('/v1/player/cards/{id}/illustration', {
        params: { header: { 'x-player-id': playerId }, path: { id } },
        signal: controller.signal,
        parseAs: 'blob',
      })
      if (data && !controller.signal.aborted) {
        url = URL.createObjectURL(data)
        setSrc(url)
      }
    }
    void read().catch(() => {
      // Keep the private cover unavailable if the request failed.
      if (!controller.signal.aborted) setSrc(undefined)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, playerId])
  return src ? <img src={src} alt="" /> : <Icon name="paw" />
}

export function Dex({
  playerId,
  english,
  scan,
  profile,
  signIn,
}: {
  playerId: string
  english: boolean
  scan: () => void
  profile: () => void
  signIn: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [page, setPage] = useState<Page>()
  const [failed, setFailed] = useState(false)
  const [after, setAfter] = useState<string>()
  const [revision, refresh] = useState(0)
  const reload = () => {
    setAfter(undefined)
    refresh((n) => n + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    async function read() {
      setFailed(false)
      const { data, error } = await api.GET('/v1/player/dex', {
        params: { header: { 'x-player-id': playerId }, query: { after } },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) throw new Error('Dex unavailable')
      setPage((prev) => {
        if (!after || !prev) return data
        const existing = new Set(prev.entries.map((entry) => entry.key))
        return {
          ...data,
          entries: [...prev.entries, ...data.entries.filter((entry) => !existing.has(entry.key))],
        }
      })
      if (data.nextDeadline)
        timer = window.setTimeout(
          reload,
          Math.max(1000, Date.parse(data.nextDeadline) - Date.parse(data.serverTime)),
        )
    }
    void read().catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    if (channel) channel.onmessage = reload
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      clearTimeout(timer)
      channel?.close()
      window.removeEventListener('online', reload)
    }
  }, [playerId, after, revision, signIn])
  return (
    <Handheld
      english={english}
      title={tr('我的图鉴', 'MY DEX')}
      secondary={
        <nav className={scanner.nav + ' ' + s.nav}>
          <button
            type="button"
            data-key="side"
            className={page?.unread ? scanner.unread : undefined}
            aria-current="page"
            onClick={reload}
          >
            <Icon name="grid" />
            {tr('图鉴', 'DEX')}
          </button>
          <div className={scanner.display}>
            {tr('物种', 'SPECIES')}
            <strong>
              <Icon name="paw" />
              {page?.openSpecies ? page.collectedSpecies + '/' + page.openSpecies : '—'}
            </strong>
          </div>
          <button type="button" data-key="side" onClick={profile}>
            <Icon name="profile" />
            {tr('个人资料', 'PROFILE')}
          </button>
        </nav>
      }
      primary={
        <button type="button" data-key="main" onClick={scan}>
          <Icon name="camera" />
          {tr('扫描', 'SCAN')}
        </button>
      }
    >
      <section className={s.page}>
        {!page && <h1>{tr('图鉴', 'Dex')}</h1>}
        {!page && !failed && <p role="status">{tr('正在加载…', 'Loading…')}</p>}
        {failed && (
          <button onClick={reload} className={s.retry}>
            {tr('无法读取图鉴，点击重试。', 'Cannot load your Dex. Tap to retry.')}
          </button>
        )}
        {page && (
          <>
            <div className={s.tools}>
              <button disabled>
                <Icon name="filter" />
                {tr('全部物种', 'All species')}
              </button>
              <button disabled>{tr('最近发现', 'Recent')} ↓</button>
            </div>
            {!page.entries.some((e) => e.coverId) && (
              <p>{tr('扫描动物，点亮图鉴。', 'Scan an animal to light up its spot.')}</p>
            )}
            <div className={s.grid}>
              {page.entries.map((entry) => {
                const tier = tiers[entry.rarity]
                return (
                  <article key={entry.key}>
                    <div className={s.image}>
                      {entry.coverId ? (
                        <Cover key={entry.coverId} playerId={playerId} id={entry.coverId} />
                      ) : (
                        <svg viewBox="0 0 100 100" aria-hidden>
                          <path fillRule="evenodd" fill="currentColor" d={shapes[entry.silhouette]} />
                        </svg>
                      )}
                      {entry.unread && <b>NEW</b>}
                      {entry.copies > 0 && <span>×{entry.copies}</span>}
                    </div>
                    <div className={s.name}>{entry.commonName?.[english ? 'en' : 'zh'] ?? '???'}</div>
                    <span className={s.badge} style={{ backgroundColor: 'var(--' + tier[2] + ')' }}>
                      {tier[english ? 1 : 0]}
                    </span>
                    {!entry.available && <div>{tr('已暂停', 'Paused')}</div>}
                  </article>
                )
              })}
            </div>
            {page.next && (
              <button type="button" className={s.more} onClick={() => setAfter(page.next!)}>
                {tr('加载更多', 'Load more')}
              </button>
            )}
          </>
        )}
      </section>
    </Handheld>
  )
}
