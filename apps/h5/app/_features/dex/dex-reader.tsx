import { decodePrivateImage } from '../../_lib/private-image'
import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'
import { Loading } from '../../_ui/loading'
import { Handheld } from '../../_ui/handheld'
import { CardNavigation, ScanKey, StatusDisplay } from '../../_ui/navigation'
import { useCollectedAccess, CardContent, readIllustration } from '../cards'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './dex.module.css'

type Card = components['schemas']['DexCard']
type Item = { card: Card; art: string }
type Options = {
  playerId: string
  slot: string
  initialId?: string
  onSelect?: (id: string) => void
  returnToRare?: () => void
  english: boolean
  unread: boolean
  updateUnread: (value: boolean) => void
  back: () => void
  scan: () => void
  signIn: () => void
}

export function DexReader(props: Options) {
  const [localId, setLocalId] = useState(props.initialId)
  const selected = props.onSelect ? props.initialId : localId
  const select = props.onSelect ?? setLocalId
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
      const art = await readIllustration(playerId, card.id, signal)
      if (!art.data) throw art.error
      if (controller.signal.aborted) return
      const url = await decodePrivateImage(art.data, controller.signal)
      if (!controller.signal.aborted) setItem({ card, art: url })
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
      secondary={
        <CardNavigation english={english} unread={props.unread} dex={back}>
          <StatusDisplay className={s.position}>
            <strong>{failed ? '—' : '…'}</strong>
          </StatusDisplay>
        </CardNavigation>
      }
      primary={<ScanKey english={english} scan={props.scan} again />}
    >
      <div className={s.page}>
        {props.returnToRare && (
          <button type="button" className={s.backToRare} onClick={props.returnToRare}>
            {tr('返回稀有卡片', 'Back to rare cards')}
          </button>
        )}
        {failed ? (
          <ReadFeedback
            state="error"
            className={s.more}
            label={tr('重试', 'Retry')}
            retry={() => {
              setFailed(false)
              retry((n) => n + 1)
            }}
          >
            {tr('无法读取这张卡片。', 'Could not load this card.')}
          </ReadFeedback>
        ) : (
          <Loading placement="page" className={s.listLoading}>
            {tr('正在读取卡片…', 'Loading card…')}
          </Loading>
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
  returnToRare,
  back,
  scan,
  select,
  signIn,
}: Options & { item: Item; select: (id: string) => void }) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const { card } = item
  useCollectedAccess(playerId, card.id, back, signIn)
  const art = item.art
  const [sharing, setSharing] = useState(false)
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
        <CardNavigation share={() => setSharing(true)} english={english} unread={unread} dex={back}>
          <StatusDisplay className={s.position}>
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
          </StatusDisplay>
        </CardNavigation>
      }
      primary={<ScanKey english={english} scan={scan} again />}
    >
      {returnToRare && (
        <button type="button" className={s.backToRare} onClick={returnToRare}>
          {tr('返回稀有卡片', 'Back to rare cards')}
        </button>
      )}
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
          playerId={playerId}
          signIn={signIn}
          poster={sharing ? { mode: 'share', close: () => setSharing(false) } : undefined}
          onIllustrated={() => setDisplayed(true)}
        />
      </div>
    </Handheld>
  )
}
