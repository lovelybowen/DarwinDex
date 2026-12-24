import { navigate, showCard, useCardLocation } from '../../_lib/player-page'
import { useLayoutEffect, useRef } from 'react'
import { playerApi as api } from '../auth'
import { Handheld } from '../../_ui/handheld'
import { Icon } from '../../_ui/icon'
import { DexReader } from '../dex'
import { rarity, readIllustration } from '../cards'
import { PrivateImage } from '../../_ui/private-image'
import { useProfile, type Identity } from '../profile-data'
import { calendar } from './growth'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './profile.module.css'

type Base = Identity & { english: boolean; back: () => void }

function readAvatar(playerId: string, version: string, signal: AbortSignal) {
  return api.GET('/v1/player/profile/avatar/{version}', {
    params: { header: { 'x-player-id': playerId }, path: { version } },
    signal,
    parseAs: 'blob',
  })
}

export function ProfileImage(
  props: Identity & ({ cardId: string; alt?: string } | { version: string; alt: string }),
) {
  const avatar = 'version' in props
  const id = avatar ? props.version : props.cardId
  return (
    <PrivateImage
      key={props.playerId + ':' + id}
      read={avatar ? readAvatar : readIllustration}
      playerId={props.playerId}
      id={id}
      onDenied={props.signIn}
      timeout={20000}
      alt={props.alt}
    />
  )
}

export function Paging({ list, english }: { list: ReturnType<typeof useProfile>; english: boolean }) {
  if (list.failed)
    return (
      <ReadFeedback state="error" retry={list.retry} label={english ? 'Retry' : '重试'}>
        {english ? 'Could not load cards.' : '暂时无法读取卡片。'}
      </ReadFeedback>
    )
  if (list.loadingMore)
    return <ReadFeedback state="loading">{english ? 'Loading more…' : '正在加载更多…'}</ReadFeedback>
  if (!list.data)
    return <ReadFeedback state="loading">{english ? 'Loading…' : '正在读取…'}</ReadFeedback>
  const { next } = list.data
  if (!next) return null
  return (
    <button className={s.more} type="button" onClick={() => list.more(next)}>
      {english ? 'Load more' : '加载更多'}
    </button>
  )
}

export function RareCards(
  props: Base & { dex: () => void; scan: () => void; unread: boolean; refresh: () => void },
) {
  const { english, back, scan, playerId, signIn, refresh } = props
  const tr = (zh: string, en: string) => (english ? en : zh)
  const list = useProfile(props, { section: 'rare' })
  const { data } = list
  const opened = useCardLocation()
  const content = useRef<HTMLDivElement>(null)
  const origin = useRef<{ id: string; scrollTop: number } | null>(null)
  useLayoutEffect(() => {
    if (opened || !content.current || !origin.current) return
    content.current.scrollTop = origin.current.scrollTop
    document.getElementById('rare-' + origin.current.id)?.focus({ preventScroll: true })
    origin.current = null
  }, [opened])
  if (opened)
    return (
      <DexReader
        playerId={playerId}
        signIn={signIn}
        slot={opened.speciesId}
        initialId={opened.id}
        onSelect={(id) => showCard(opened.speciesId, id, true)}
        unread={props.unread}
        updateUnread={refresh}
        english={english}
        scan={scan}
        back={props.dex}
        returnToRare={() => navigate('rare')}
      />
    )
  return (
    <Handheld
      contentRef={content}
      english={english}
      title={tr('稀有卡片', 'RARE CARDS')}
      primary={
        <button data-key="neutral" type="button" onClick={back}>
          <Icon name="back" />
          {tr('返回档案', 'BACK TO PROFILE')}
        </button>
      }
    >
      <section className={s.rare}>
        {data?.total === 0 ? (
          <ReadFeedback state="empty" className={s.empty}>
            <div className={s.badge}>
              <Icon name="gem" />
            </div>
            <h1>{tr('还没有稀有卡片', 'No rare cards yet')}</h1>
            <p>
              {tr(
                '取得时为稀有、史诗或传说的卡片会显示在这里。',
                'Rare, Epic and Legendary cards you collect will appear here.',
              )}
            </p>
            <small>{tr('其他卡片都在图鉴中。', 'Your other cards are in your Dex.')}</small>
          </ReadFeedback>
        ) : (
          data && (
            <>
              <p>
                {tr(
                  '取得时为稀有、史诗或传说的卡片会保留在这里，即使物种后来调档。',
                  'Rare, Epic and Legendary cards stay here even if the species changes tier.',
                )}
              </p>
              {data.cards.map((card) => {
                const tier = rarity(card.rarity, english)
                const name = card.commonName[english ? 'en' : 'zh']
                const date = calendar(card.collectedOn, english, true)
                return (
                  <button
                    type="button"
                    className={s.panel}
                    key={card.id}
                    id={'rare-' + card.id}
                    onClick={() => {
                      origin.current = { id: card.id, scrollTop: content.current!.scrollTop }
                      showCard(card.speciesId, card.id)
                    }}
                  >
                    <ProfileImage {...props} cardId={card.id} />
                    <span className={s.pair}>
                      {name}
                      <b style={{ backgroundColor: tier.backgroundColor }}>{tier.label}</b>
                    </span>
                    <small>
                      {tr(date + ' 入鉴 · 打开卡片 ›', 'Collected ' + date + ' · Open card ›')}
                    </small>
                  </button>
                )
              })}
              <small>
                {tr(
                  '共 ' + data.total + ' 张 · 按取得档',
                  data.total +
                    (data.total === 1 ? ' qualifying card' : ' qualifying cards') +
                    ' · Tier when created',
                )}
              </small>
            </>
          )
        )}
        <Paging list={list} english={english} />
      </section>
    </Handheld>
  )
}
