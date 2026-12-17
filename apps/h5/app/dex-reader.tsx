import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { api } from './player-session'
import { Handheld } from './handheld'
import { Icon } from './viewfinder'
import { CardContent, useAsset } from './pending-card'
import scanner from './scanner.module.css'
import s from './dex.module.css'

type Card = components['schemas']['DexCard']
type Item = { card: Card; art: Blob }
type Options = {
  playerId: string
  slot: string
  english: boolean
  unread: boolean
  updateUnread: (value: boolean) => void
  back: () => void
  scan: () => void
  signIn: () => void
}

export function DexReader(props: Options) {
  const [selected, select] = useState<string>()
  return <Individual key={selected ?? 'latest'} {...props} selected={selected} select={select} />
}

function Individual(props: Options & { selected?: string; select: (id: string) => void }) {
  const { playerId, slot, english, back, signIn, selected } = props
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [item, setItem] = useState<Item>()
  const [failed, setFailed] = useState(false)
  const [revision, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    const header = { 'x-player-id': playerId }
    async function read() {
      const { data: card, error } = await api.GET('/v1/player/dex/{speciesId}/cards', {
        params: { header, path: { speciesId: slot }, query: { cardId: selected } },
        signal,
      })
      if (!card) throw error
      if (selected && card.id !== selected) throw new Error('Unexpected card')
      const params = { header, path: { id: card.id } }
      const art = await api.GET('/v1/player/cards/{id}/illustration', {
        params,
        signal,
        parseAs: 'blob',
      })
      if (!art.data) throw art.error
      if (!signal.aborted) setItem({ card, art: art.data })
    }
    void read().catch((error) => {
      if (controller.signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      setFailed(true)
    })
    return () => controller.abort()
  }, [playerId, slot, selected, revision, signIn])
  if (item) return <Opened {...props} item={item} />
  return (
    <Handheld
      title={tr('我的卡片', 'MY CARD')}
      english={english}
      blocked={failed}
      primary={
        <button type="button" data-key="neutral" onClick={back}>
          {tr('返回图鉴', 'BACK TO DEX')}
        </button>
      }
    >
      <div className={s.page}>
        {failed ? (
          <>
            <p role="alert">{tr('无法读取这张卡片。', 'Could not load this card.')}</p>
            <button
              className={s.more}
              onClick={() => {
                setFailed(false)
                retry((n) => n + 1)
              }}
            >
              {tr('重试', 'Retry')}
            </button>
          </>
        ) : (
          <p role="status">{tr('正在读取卡片…', 'Loading card…')}</p>
        )}
      </div>
    </Handheld>
  )
}

function Opened({
  item,
  english,
  playerId,
  unread,
  updateUnread,
  back,
  scan,
  select,
  signIn,
}: Options & { item: Item; select: (id: string) => void }) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const { card } = item
  const art = useAsset(item.art)
  const [failed, setFailed] = useState(false)
  const start = useRef<{ x: number; y: number } | undefined>(undefined)
  const [displayed, setDisplayed] = useState(false)
  const [revision, retry] = useState(0)
  useEffect(() => {
    if (!displayed || document.hidden) return
    let live = true
    async function acknowledge() {
      const { data, error } = await api.POST('/v1/player/cards/{id}/read', {
        params: { header: { 'x-player-id': playerId }, path: { id: card.id } },
        signal: AbortSignal.timeout(20000),
      })
      if (!data) throw error
      if (live) updateUnread(data.unread)
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel('scan.' + playerId)
        channel.postMessage('read')
        channel.close()
      }
    }
    void acknowledge().catch((error) => {
      if (!live) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      setFailed(true)
    })
    return () => {
      live = false
    }
  }, [displayed, revision, playerId, card.id, signIn, updateUnread])
  const name = card.identification.commonName[english ? 'en' : 'zh']
  return (
    <Handheld
      english={english}
      title={tr('我的卡片', 'MY CARD')}
      secondary={
        <nav className={scanner.nav}>
          <button
            data-key="side"
            type="button"
            onClick={back}
            className={unread ? scanner.unread : undefined}
            aria-description={unread ? tr('有新收藏', 'New collection') : undefined}
          >
            <Icon name="grid" />
            {tr('图鉴', 'DEX')}
          </button>
          <div className={scanner.display + ' ' + s.position}>
            <span>{name}</span>
            {card.next && card.previous ? (
              <div>
                <button
                  type="button"
                  aria-label={tr('上一张', 'Previous card')}
                  onClick={() => select(card.previous!)}
                >
                  ‹
                </button>
                <strong>
                  {card.position}/{card.copies}
                </strong>
                <button
                  type="button"
                  aria-label={tr('下一张', 'Next card')}
                  onClick={() => select(card.next!)}
                >
                  ›
                </button>
              </div>
            ) : (
              <strong>{tr('1 张卡', '1 CARD')}</strong>
            )}
          </div>
          <button data-key="side" type="button" disabled aria-describedby="pending-actions">
            <Icon name="share" />
            {tr('分享', 'SHARE')}
          </button>
        </nav>
      }
      primary={
        <button data-key="main" onClick={scan}>
          <Icon name="camera" />
          {tr('再次扫描', 'SCAN AGAIN')}
        </button>
      }
    >
      {failed && (
        <button
          type="button"
          className={s.more}
          onClick={() => {
            setFailed(false)
            retry((n) => n + 1)
          }}
        >
          {tr('未能标记已读，点此重试', 'Could not mark as read. Retry')}
        </button>
      )}
      <div
        className={s.swipe}
        onTouchStart={(e) => {
          const touch = e.touches[0]
          start.current =
            e.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined
        }}
        onTouchEnd={(e) => {
          const from = start.current
          start.current = undefined
          const touch = e.changedTouches[0]
          if (!from || !touch || e.currentTarget.querySelector('dialog[open]')) return
          const dx = touch.clientX - from.x
          if (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(touch.clientY - from.y)) return
          const id = dx < 0 ? card.next : card.previous
          if (id) select(id)
        }}
      >
        <CardContent
          english={english}
          card={card}
          identification={card.identification}
          art={art}
          originalPhoto={
            <Original
              playerId={playerId}
              cardId={card.id}
              name={name}
              signIn={signIn}
              english={english}
            />
          }
          copies={card.copies}
          onIllustrated={() => setDisplayed(true)}
        />
      </div>
    </Handheld>
  )
}

// Mount only inside the original-photo slide. Every revisit must recheck
// access, including when switching directly from a previously viewed image.
function Original({
  playerId,
  cardId,
  name,
  signIn,
  english,
}: Pick<Options, 'playerId' | 'signIn' | 'english'> & { cardId: string; name: string }) {
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [revision, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    async function load() {
      const { data, error } = await api.GET('/v1/player/cards/{id}/original', {
        params: { header: { 'x-player-id': playerId }, path: { id: cardId } },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        parseAs: 'blob',
      })
      if (controller.signal.aborted) return
      if (error?.code === 'forbidden' || error?.code === 'unauthorized') return signIn()
      if (!data) throw new Error('Original unavailable')
      url = URL.createObjectURL(data)
      setSrc(url)
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [playerId, cardId, revision, signIn])
  if (src) return <img src={src} alt={name} />
  if (failed)
    return (
      <button
        type="button"
        className={s.more}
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
