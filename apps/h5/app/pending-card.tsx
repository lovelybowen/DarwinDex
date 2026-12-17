import type { CardAction } from './collection-client'
import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Icon as KeyIcon } from './viewfinder'
import { CardContent, CardIcon as Icon, useAsset } from './card-details'
import type { GuideData } from './guide'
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
  slot: { id: string; instanceId: string }
  fetchedAt: number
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

export function PendingCard({
  view,
  playerId,
  signIn,
  english,
  decide,
  check,
  dex,
  scan,
}: {
  view: PendingView
  playerId: string
  signIn: () => void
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
        playerId={playerId}
        signIn={signIn}
        pending={view.slot}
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
