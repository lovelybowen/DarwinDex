import { navigate, showCard, useCardLocation } from '../../_lib/player-page'
import { Tile, Silhouette } from '@darwindex/ui/tile'
import tileStyles from '@darwindex/ui/tile.module.css'
import { useEffect, useRef, useState } from 'react'
import { useDex, type Entry } from './use-dex'
import { Handheld } from '../../_ui/handheld'
import { PlayerNavigation, ScanKey, StatusDisplay } from '../../_ui/navigation'
import { ClueGuide, rarity, readIllustration } from '../cards'
import { PrivateImage } from '../../_ui/private-image'
import { DexReader } from './dex-reader'
import { DexFilters, orderNames } from './dex-filters'
import { Icon } from '../../_ui/icon'
import { Dialog } from '../../_ui/dialog'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './dex.module.css'

function Badge({ entry, english }: { entry: Entry; english: boolean }) {
  const tier = rarity(entry.rarity, english)
  return (
    <span className={tileStyles.badge} style={{ backgroundColor: tier.backgroundColor }}>
      {tier.label}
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

function HiddenCover({ entry }: { entry: Entry }) {
  return entry.silhouettePng ? (
    <img src={'data:image/png;base64,' + entry.silhouettePng} alt="" />
  ) : (
    <Silhouette shape={entry.silhouette} />
  )
}

function Clue({ entry, english, close }: { entry: Entry; english: boolean; close: () => void }) {
  const [zh, en] = hints[entry.silhouette]
  return (
    <Dialog
      className={s.dialog + ' ' + s.clue + ' ' + tileStyles.clue}
      onDismiss={close}
      scroll="top"
      aria-label={english ? 'Discovery clue' : '发现线索'}
    >
      <div className={tileStyles.image}>
        <HiddenCover entry={entry} />
      </div>
      <h2>???</h2>
      <Badge entry={entry} english={english} />
      <ClueGuide className={s.hint} english={english} guide={entry.clue ?? { zh, en }} close={close} />
    </Dialog>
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
  const { page, failed, filters, filtered, apply, reload, updateUnread, more } = useDex(
    playerId,
    signIn,
    collected,
    paused,
  )
  const [editing, edit] = useState(false)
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
            <StatusDisplay className={s.species}>
              {tr('物种', 'SPECIES')}
              <strong>
                <Icon name="paw" />
                {page?.openSpecies ? page.collectedSpecies + '/' + page.openSpecies : '—'}
              </strong>
            </StatusDisplay>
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
        {!page && <h1>{tr('图鉴', 'Dex')}</h1>}
        {!page && !failed && <ReadFeedback state="loading">{tr('正在加载…', 'Loading…')}</ReadFeedback>}
        {failed && (
          <ReadFeedback
            state="error"
            retry={reload}
            className={s.retry}
            label={tr('无法读取图鉴，点击重试。', 'Cannot load your Dex. Tap to retry.')}
          />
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
                  </ReadFeedback>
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
            <div className={paused ? s.paused + ' ' + tileStyles.paused : tileStyles.grid}>
              {page.entries.map((entry) => {
                const cover = entry.coverId ? (
                  <PrivateImage
                    key={playerId + ':' + entry.coverId}
                    read={readIllustration}
                    playerId={playerId}
                    id={entry.coverId}
                  />
                ) : (
                  <HiddenCover entry={entry} />
                )
                const open = () => (entry.coverId ? showCard(entry.key, entry.coverId) : setClue(entry))
                return (
                  <article key={entry.key} id={'entry-' + entry.key}>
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
            {page.next && (
              <button type="button" className={s.more} onClick={() => more(page.next!)}>
                {tr('加载更多', 'Load more')}
              </button>
            )}
          </>
        )}
        {editing && (
          <DexFilters
            english={english}
            filters={filters}
            apply={(next) => {
              edit(false)
              apply(next)
            }}
            close={() => edit(false)}
          />
        )}
        {clue && <Clue entry={clue} english={english} close={() => setClue(undefined)} />}
      </section>
    </Handheld>
  )
}
