import { Clue } from './clue'
import { navigate, showCard, useCardLocation } from '../../_lib/player-page'
import { Tile, Silhouette } from '@darwindex/ui/tile'
import tileStyles from '@darwindex/ui/tile.module.css'
import { useEffect, useRef, useState } from 'react'
import { useDex, type Entry } from './use-dex'
import { Handheld } from '../../_ui/handheld'
import { MetricDisplay, PlayerNavigation, ScanKey } from '../../_ui/navigation'
import { readIllustration } from '../cards'
import { PrivateImage } from '../../_ui/private-image'
import { DexReader } from './dex-reader'
import { DexTools } from './dex-filters'
import { Icon } from '../../_ui/icon'
import { Loading } from '../../_ui/loading'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './dex.module.css'

function HiddenCover({ entry }: { entry: Entry }) {
  return entry.silhouettePng ? (
    <img src={'data:image/png;base64,' + entry.silhouettePng} alt="" />
  ) : (
    <Silhouette shape={entry.silhouette} />
  )
}

export function Dex({
  collected = false,
  paused = false,
  playerId,
  english,
  scan,
  profile,
  signIn,
}: {
  collected?: boolean
  paused?: boolean
  playerId: string
  english: boolean
  scan: () => void
  profile: () => void
  signIn: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const {
    page,
    failed,
    filters,
    filtered,
    apply,
    reload,
    updateUnread,
    more,
    loadingMore,
    failedMore,
    retryMore,
  } = useDex(playerId, signIn, collected, paused)
  const [clue, setClue] = useState<Entry>()
  const detail = useCardLocation()
  const slot = detail?.speciesId
  const origin = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (slot || !origin.current) return
    document
      .getElementById('entry-' + origin.current)
      ?.querySelector('button')
      ?.focus()
    origin.current = undefined
  }, [slot])
  if (slot)
    return (
      <DexReader
        playerId={playerId}
        english={english}
        slot={slot}
        initialId={detail?.id}
        onSelect={(id) => showCard(slot, id, true)}
        signIn={signIn}
        scan={scan}
        back={() => {
          origin.current = slot
          navigate(paused ? 'paused' : collected ? 'collected' : 'dex')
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
          <PlayerNavigation
            english={english}
            current="dex"
            unread={page?.unread}
            dex={reload}
            profile={profile}
          >
            <MetricDisplay label={tr('物种', 'SPECIES')} pending={!page && !failed}>
              <Icon name="paw" />
              {page?.openSpecies ? page.collectedSpecies + '/' + page.openSpecies : '—'}
            </MetricDisplay>
          </PlayerNavigation>
        )
      }
      primary={
        paused ? (
          <button type="button" data-key="neutral" onClick={() => navigate('dex')}>
            <Icon name="back" />
            {tr('返回图鉴', 'BACK TO DEX')}
          </button>
        ) : (
          <ScanKey english={english} scan={scan} />
        )
      }
    >
      <section className={s.page}>
        {!paused && <DexTools english={english} filters={filters} apply={apply} />}
        {paused && !page && <h1>{tr('图鉴', 'Dex')}</h1>}
        {!page && !failed && (
          <Loading placement="page" className={s.listLoading}>
            {tr('正在加载图鉴…', 'Loading your Dex…')}
          </Loading>
        )}
        {failed && !failedMore && (
          <ReadFeedback state="error" retry={reload} label={tr('重试', 'Retry')}>
            {tr('暂时无法读取图鉴。', 'Could not load your Dex.')}
          </ReadFeedback>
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
                  <ReadFeedback state="empty" className={s.none}>
                    <svg aria-hidden="true" viewBox="0 0 36 36" shapeRendering="crispEdges">
                      <path fill="var(--edge)" d="M20 24l4-4 11 11v2l-2 2h-2z" />
                      <path fill="var(--function-top)" d="M22 24l2-2 10 9-3 3z" />
                      <path
                        fill="var(--info)"
                        d="M22 22h4v2h-2v2h-2zM10 3h10v2h4v4h2v12h-2v3h-4v2H10v-2H6v-3H4V9h2V5h4z"
                      />
                      <path
                        fill="var(--raised)"
                        d="M10 5h10v2h3v3h1v10h-2v2h-3v2h-8v-2H8v-2H6V10h1V7h3z"
                      />
                      <path fill="var(--ink)" d="M7 7h3V5h5v1h-5v2H8v3H7z" />
                      <path
                        fill="var(--gold)"
                        d="M11 10h3v4h-3zM16 10h3v4h-3zM8 14h2v3H8zM20 14h2v3h-2zM13 15h4v2h2v4h-3v-1h-2v1h-3v-4h2z"
                      />
                      <path
                        fill="var(--primary-top)"
                        d="M30 2h1v2h2v1h-2v2h-1V5h-2V4h2zM4 26h1v2h2v1H5v2H4v-2H2v-1h2z"
                      />
                    </svg>
                    <h1>{tr('没有找到匹配的物种', 'No matching species')}</h1>
                    <p>{tr('试试其他筛选条件吧', 'Try different filters.')}</p>
                  </ReadFeedback>
                ) : (
                  <>
                    {!page.collectedSpecies && !filtered && (
                      <ReadFeedback state="empty">
                        {tr(
                          '点击剪影查看线索。扫描动物，点亮图鉴。',
                          'Tap a silhouette for a clue. Scan an animal to light up its spot.',
                        )}
                      </ReadFeedback>
                    )}
                  </>
                )}
                {page.pausedSpecies > 0 && (
                  <button type="button" className={s.more} onClick={() => navigate('paused')}>
                    {tr('暂停收集的物种', 'Paused species')} · {page.pausedSpecies}
                  </button>
                )}
              </>
            )}
            <div
              className={paused ? s.paused + ' ' + tileStyles.paused : tileStyles.grid + ' ' + s.catalog}
            >
              {page.entries.map((entry, index) => {
                const cover = entry.coverId ? (
                  <PrivateImage
                    key={playerId + ':' + entry.coverId}
                    read={readIllustration}
                    timeout={20000}
                    placeholder={
                      <i className={s.paw} aria-hidden>
                        <Icon name="paw" />
                      </i>
                    }
                    playerId={playerId}
                    id={entry.coverId}
                  />
                ) : (
                  <HiddenCover entry={entry} />
                )
                const open = () =>
                  entry.coverId
                    ? showCard(entry.key, entry.coverId)
                    : setClue(clue?.key === entry.key ? undefined : entry)
                return (
                  <article
                    style={{ animationDelay: Math.min(index, 8) * 35 + 'ms' }}
                    data-hidden={!entry.coverId}
                    key={entry.key}
                    id={'entry-' + entry.key}
                  >
                    {paused && entry.coverId ? (
                      <>
                        <div className={tileStyles.image}>
                          {cover}
                          {entry.unread && <b>NEW</b>}
                        </div>
                        <div>
                          <div className={tileStyles.name}>
                            {entry.commonName?.[english ? 'en' : 'zh']}
                          </div>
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
                        className={tileStyles.tile}
                        onClick={open}
                        aria-expanded={entry.coverId ? undefined : clue?.key === entry.key}
                        aria-haspopup={entry.coverId ? undefined : 'dialog'}
                      >
                        <Tile
                          name={entry.commonName?.[english ? 'en' : 'zh']}
                          cover={cover}
                          english={english}
                          tier={entry.rarity}
                          copies={entry.copies ? '×' + entry.copies : undefined}
                          unread={entry.unread}
                        />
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
            {failedMore ? (
              <ReadFeedback state="error" retry={retryMore} label={tr('重试', 'Retry')}>
                {tr('暂时无法加载更多物种。', 'Could not load more species.')}
              </ReadFeedback>
            ) : loadingMore ? (
              <Loading placement="page" className={s.moreLoading}>
                {tr('正在加载更多…', 'Loading more…')}
              </Loading>
            ) : (
              page.next && (
                <button type="button" className={s.more} onClick={() => more(page.next!)}>
                  {tr('加载更多', 'Load more')}
                </button>
              )
            )}
          </>
        )}
        {clue && <Clue entry={clue} english={english} close={() => setClue(undefined)} />}
      </section>
    </Handheld>
  )
}
