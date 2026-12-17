import { useCallback, useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { api } from './player-session'
import { Handheld } from './handheld'
import { tiers } from './card-details'
import { DexReader } from './dex-reader'
import { DexFilters, type Filters, orderNames } from './dex-filters'
import { Speech } from './guide'
import g from './guide.module.css'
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

type Entry = Page['entries'][number]

function Silhouette({ entry }: { entry: Entry }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path fillRule="evenodd" fill="currentColor" d={shapes[entry.silhouette]} />
    </svg>
  )
}

function Badge({ entry, english }: { entry: Entry; english: boolean }) {
  const tier = tiers[entry.rarity]
  return (
    <span className={s.badge} style={{ backgroundColor: 'var(--' + tier[2] + ')' }}>
      {tier[english ? 1 : 0]}
    </span>
  )
}

// Reviewed category hints for catalog entries that predate discovery clues.
const hints: Record<Entry['silhouette'], [string, string]> = {
  fish: [
    '看看池塘水面下，芦苇丛边也许有鳞片闪光。',
    'Look just below the surface of a pond. Watch for a flash of scales near the reeds.',
  ],
  bird: [
    '清晨听听树梢的声音，看看枝头有没有轻轻晃动。',
    'Listen at dawn. Watch for a branch trembling high in a tree.',
  ],
  quadruped: [
    '留意安静角落里轻轻移动的耳朵和脚印。',
    'Look for twitching ears and little tracks in a quiet corner.',
  ],
  turtle: [
    '远远观察晒暖的石头，留意缓慢移动的身影。',
    'Watch a sunlit rock from a distance. Look for slow movement.',
  ],
  butterfly: [
    '看看花瓣间，留意随风轻轻摆动的翅膀。',
    'Look among the petals for wings moving in the breeze.',
  ],
  spider: [
    '看看树枝间是否有一根反光的细丝。',
    'Watch for a fine thread catching the light between twigs.',
  ],
  frog: [
    '雨后听听水边的声音，留意叶子下的动静。',
    'Listen near water after rain. Look for movement beneath the leaves.',
  ],
  animal: [
    '在安静的地方停一停，留意周围细小的动静。',
    'Pause in a quiet place and watch for tiny movements.',
  ],
}

function Clue({ entry, english, close }: { entry: Entry; english: boolean; close: () => void }) {
  function dismiss() {
    dialog.current?.close()
    close()
  }
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    panel.scrollTop = 0
    return () => panel.close()
  }, [])
  const [zh, en] = hints[entry.silhouette]
  return (
    <dialog
      ref={dialog}
      className={s.dialog + ' ' + s.clue}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      aria-label={english ? 'Discovery clue' : '发现线索'}
    >
      <div className={s.image}>
        <Silhouette entry={entry} />
      </div>
      <h2>???</h2>
      <Badge entry={entry} english={english} />
      <div className={s.hint + ' ' + g.guide}>
        <img src="/lin.webp" alt="" />
        <div className={g.bubble}>
          <b>{english ? 'DR. LIN' : '林博士'}</b>
          <Speech
            english={english}
            data={{ guide: entry.clue ?? { zh, en } }}
            close={
              <button type="button" onClick={dismiss}>
                {english ? 'Close' : '关闭'}
              </button>
            }
          />
        </div>
      </div>
    </dialog>
  )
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
  collected = false,
  playerId,
  english,
  scan,
  profile,
  signIn,
}: {
  collected?: boolean
  playerId: string
  english: boolean
  scan: () => void
  profile: () => void
  signIn: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [page, setPage] = useState<Page>()
  const [failed, setFailed] = useState(false)
  const [filters, setFilters] = useState<Filters>(collected ? { collection: 'collected' } : {})
  const [editing, edit] = useState(false)
  const [clue, setClue] = useState<Entry>()
  const [slot, setSlot] = useState<string>()
  const depth = useRef(1)
  const origin = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (slot || !origin.current) return
    document
      .getElementById('entry-' + origin.current)
      ?.querySelector('button')
      ?.focus()
    origin.current = undefined
  }, [slot])
  const filtered = !!(
    filters.q ||
    filters.category ||
    filters.rarity ||
    (filters.collection && filters.collection !== 'all')
  )
  const updateUnread = useCallback(
    (unread: boolean) => setPage((current) => current && { ...current, unread }),
    [],
  )
  function resetPages() {
    depth.current = 1
    setPage(undefined)
    setAfter(undefined)
  }
  function apply(next: Filters) {
    edit(false)
    setFilters(next)
    resetPages()
  }
  const [paused, setPaused] = useState(false)
  function switchSection() {
    resetPages()
    setPaused((v) => !v)
  }
  const [after, setAfter] = useState<string>()
  const [revision, refresh] = useState(0)
  const reload = () => {
    setAfter(undefined)
    refresh((n) => n + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function fetchPage(cursor?: string) {
      const { data, error } = await api.GET('/v1/player/dex', {
        params: {
          header: { 'x-player-id': playerId },
          query: { ...(!paused ? filters : {}), after: cursor, section: paused ? 'paused' : 'open' },
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) throw new Error('Dex unavailable')
      return data
    }
    async function read() {
      setFailed(false)
      const data = await fetchPage(after)
      if (!data || signal.aborted) return
      if (after && !data.restart) {
        depth.current++
        setPage((previous) =>
          previous ? { ...data, entries: [...previous.entries, ...data.entries] } : data,
        )
        return
      }
      // Refresh all loaded pages together. An invalid cursor replaces the old
      // result, never joining entries across two catalog revisions.
      let pages = 1
      let fresh = data
      while (!fresh.restart && fresh.next && pages < depth.current) {
        const next = await fetchPage(fresh.next)
        if (!next || signal.aborted) return
        if (next.restart) {
          fresh = next
          pages = 1
          break
        }
        fresh = { ...next, entries: [...fresh.entries, ...next.entries] }
        pages++
      }
      depth.current = pages
      setPage(fresh)
    }
    void read().catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    if (channel) channel.onmessage = reload
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      channel?.close()
      window.removeEventListener('online', reload)
    }
  }, [playerId, after, revision, signIn, paused, filters])
  // A slow page fetch cannot cancel the refresh for a card coming due.
  useEffect(() => {
    if (!page?.serverTime) return
    const timer = window.setTimeout(
      reload,
      page.nextDeadline
        ? Math.min(60000, Math.max(1000, Date.parse(page.nextDeadline) - Date.parse(page.serverTime)))
        : 60000,
    )
    return () => clearTimeout(timer)
  }, [page])
  if (slot)
    return (
      <DexReader
        playerId={playerId}
        english={english}
        slot={slot}
        signIn={signIn}
        scan={scan}
        back={() => {
          origin.current = slot
          setSlot(undefined)
          reload()
        }}
        unread={page?.unread ?? false}
        updateUnread={updateUnread}
      />
    )
  return (
    <Handheld
      english={english}
      title={tr('我的图鉴', 'MY DEX')}
      secondary={
        !paused && (
          <nav className={scanner.nav + ' ' + s.nav}>
            <button
              type="button"
              data-key="side"
              className={page?.unread ? scanner.unread : undefined}
              aria-current="page"
              aria-description={page?.unread ? tr('有新收藏', 'New collection') : undefined}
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
        )
      }
      primary={
        paused ? (
          <button type="button" data-key="neutral" onClick={switchSection}>
            {tr('返回图鉴', 'BACK TO DEX')}
          </button>
        ) : (
          <button type="button" data-key="main" onClick={scan}>
            <Icon name="camera" />
            {tr('扫描', 'SCAN')}
          </button>
        )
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
            {paused ? (
              <>
                <h1>{tr('暂停收集的物种', 'Paused species')}</h1>
                <p>
                  {tr(
                    '这些卡片仍属于你。暂停期间不计入开放图鉴进度。',
                    'These cards are still yours. They don’t count toward the open Dex while collection is paused.',
                  )}
                </p>
              </>
            ) : (
              <>
                {filtered && page.entries.length === 0 ? (
                  <div className={s.none}>
                    <button className={s.query} onClick={() => edit(true)}>
                      {filters.q ?? tr('筛选和排序', 'Filter & sort')}
                    </button>
                    <Icon name="grid" />
                    <h1>{tr('没有匹配结果', 'No matches')}</h1>
                    <p>
                      {tr(
                        '名称搜索只匹配已收集的物种。请更换名称或清除筛选条件。',
                        'Name search only finds animals already in your Dex. Try a different name or clear the filters.',
                      )}
                    </p>
                    <button className={s.clear} onClick={() => apply({})}>
                      {tr('清除筛选', 'CLEAR FILTERS')}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className={s.tools}>
                      <button aria-haspopup="dialog" onClick={() => edit(true)}>
                        <Icon name="filter" />
                        {filtered ? tr('筛选条件', 'Filters') : tr('全部物种', 'All species')}
                      </button>
                      <button aria-haspopup="dialog" onClick={() => edit(true)}>
                        {orderNames[filters.sort ?? 'recent'][english ? 1 : 0]} ↓
                      </button>
                    </div>
                    {filtered && (
                      <button className={s.more} onClick={() => apply({})}>
                        {tr('清除筛选', 'Clear filters')}
                        {filters.q ? ' · ' + filters.q : ''}
                      </button>
                    )}
                    {!page.collectedSpecies && !filtered && (
                      <p>
                        {tr(
                          '点击剪影查看线索。扫描动物，点亮图鉴。',
                          'Tap a silhouette for a clue. Scan an animal to light up its spot.',
                        )}
                      </p>
                    )}
                  </>
                )}
                {page.pausedSpecies > 0 && (
                  <button type="button" className={s.more} onClick={switchSection}>
                    {tr('暂停收集的物种', 'Paused species')} · {page.pausedSpecies}
                  </button>
                )}
              </>
            )}
            <div className={paused ? s.paused : s.grid}>
              {page.entries.map((entry) => {
                const open = () => (entry.coverId ? setSlot(entry.key) : setClue(entry))
                return (
                  <article key={entry.key} id={'entry-' + entry.key}>
                    {paused && entry.coverId ? (
                      <>
                        <div className={s.image}>
                          <Cover key={entry.coverId} id={entry.coverId} playerId={playerId} />
                          {entry.unread && <b>NEW</b>}
                        </div>
                        <div>
                          <div className={s.name}>{entry.commonName?.[english ? 'en' : 'zh']}</div>
                          <span>
                            {tr(
                              entry.copies + '\u00a0张卡 · 已暂停收集',
                              entry.copies +
                                (entry.copies === 1 ? ' card' : ' cards') +
                                ' · Collection paused',
                            )}
                          </span>
                        </div>
                        <button type="button" onClick={open}>
                          {tr('查看卡片', 'View cards')}
                          <span aria-hidden>›</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={s.tile}
                        onClick={open}
                        aria-haspopup={entry.coverId ? undefined : 'dialog'}
                      >
                        <span className={s.image}>
                          {entry.coverId ? (
                            <Cover key={entry.coverId} playerId={playerId} id={entry.coverId} />
                          ) : (
                            <Silhouette entry={entry} />
                          )}
                          {entry.unread && <b>NEW</b>}
                          {entry.copies > 0 && <span>×{entry.copies}</span>}
                        </span>
                        <span className={s.name}>
                          {entry.commonName?.[english ? 'en' : 'zh'] ?? '???'}
                        </span>
                        <Badge entry={entry} english={english} />
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
            {paused && (
              <p>
                {tr(
                  '恢复收集后，这些卡片会回到图鉴中。',
                  'You’ll see them back in your Dex when collection resumes.',
                )}
              </p>
            )}
            {page.next && (
              <button type="button" className={s.more} onClick={() => setAfter(page.next!)}>
                {tr('加载更多', 'Load more')}
              </button>
            )}
          </>
        )}
        {editing && (
          <DexFilters english={english} filters={filters} apply={apply} close={() => edit(false)} />
        )}
        {clue && <Clue entry={clue} english={english} close={() => setClue(undefined)} />}
      </section>
    </Handheld>
  )
}
