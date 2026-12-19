import type { CardAction } from './collection-client'
import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { type PendingSlot, CardContent, CardIcon as Icon, useAsset, type GuideData } from '../cards'
import { Countdown } from './countdown'
import { DiscardDialog } from './discard-dialog'
import { Handheld } from '../../_ui/handheld'
import { CardNavigation, ControlPanel, ScanKey, StatusDisplay } from '../../_ui/navigation'
import s from './pending-card.module.css'

type Card = components['schemas']['PendingCard']
export type PendingView = {
  resolve: (action: CardAction | 'check') => Promise<number | void>
  kind: 'pending'
  card: Card
  identification: GuideData['identification']
  art: Blob
  slot: PendingSlot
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

export function PendingCard({
  view,
  playerId,
  signIn,
  english,
  dex,
  scan,
}: {
  view: PendingView
  playerId: string
  signIn: () => void
  english: boolean
  dex: () => void
  scan: () => void
}) {
  const { card, identification, resolve } = view
  const [submitting, setSubmitting] = useState(false)
  const [failed, setFailed] = useState<CardAction>()
  const [confirming, setConfirming] = useState(false)
  const [poster, setPoster] = useState<'preview' | 'share'>()
  const left = useCountdown(view)
  const blocked = submitting || !left
  const [copies, setCopies] = useState<number>()
  useEffect(() => {
    if ((left && failed !== 'discard') || submitting || copies) return
    let closed = false
    let timer: number | undefined
    async function verify() {
      const result = await resolve('check')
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
  }, [left === 0, submitting, copies, resolve, failed])
  async function submit(action: CardAction) {
    if (blocked) return
    setSubmitting(true)
    setFailed(undefined)
    try {
      const result = await resolve(action)
      if (result) setCopies(result)
    } catch {
      setFailed(action)
    } finally {
      setSubmitting(false)
    }
  }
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
          <CardNavigation
            share={art ? () => setPoster('share') : undefined}
            english={english}
            unread
            dex={dex}
          >
            <StatusDisplay>
              {name}
              <strong>{tr(copies + '\u00a0张卡', copies + (copies === 1 ? ' CARD' : ' CARDS'))}</strong>
            </StatusDisplay>
          </CardNavigation>
        ) : (
          <>
            <ControlPanel>
              <button
                data-key="side"
                disabled={!art || blocked}
                onClick={() => setPoster('preview')}
                aria-haspopup="dialog"
              >
                <Icon kind="card" />
                {tr('卡面', 'CARD')}
              </button>
              <StatusDisplay live>
                {failed === 'save' ? (
                  <span className={s.failure} role="alert">
                    {tr('保存未确认', 'UNCONFIRMED')}
                  </span>
                ) : (
                  title
                )}
                <strong>100%</strong>
              </StatusDisplay>
              <button
                type="button"
                className={s.discard}
                disabled={blocked}
                onClick={() => setConfirming(true)}
                aria-haspopup="dialog"
              >
                <Icon kind="discard" />
                {tr('丢弃', 'DISCARD')}
              </button>
            </ControlPanel>
            <Countdown left={left} english={english} />
          </>
        )
      }
      primary={
        copies ? (
          <ScanKey english={english} scan={scan} again />
        ) : (
          <button data-key="main" disabled={blocked} onClick={() => void submit('save')}>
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
        poster={
          poster && {
            mode: poster,
            close: () => setPoster(undefined),
            countdown: !copies && <Countdown preview left={left} english={english} />,
          }
        }
      />
      {confirming && !copies && (
        <DiscardDialog
          english={english}
          name={name}
          scientificName={identification.scientificName}
          art={art}
          pending={submitting}
          failed={failed === 'discard'}
          left={left}
          cancel={() => setConfirming(false)}
          confirm={() => void submit('discard')}
        />
      )}
    </Handheld>
  )
}
