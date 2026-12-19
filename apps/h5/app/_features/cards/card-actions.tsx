import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Dialog } from '../../_ui/dialog'
import sheet from '../../_ui/card-sheet.module.css'
import { playerApi } from '../auth'
import { announceProfileChange } from '../profile-data'
import s from './card-actions.module.css'

type Props = {
  card: Pick<components['schemas']['DexCard'], 'id' | 'identification' | 'copies' | 'foundOn'> & {
    position?: number
  }
  art?: string
  english: boolean
  playerId: string
  signIn: () => void
  back: () => void
  select?: (id: string) => void
}

export function CardActions({ card, art, english, playerId, signIn, back, select }: Props) {
  const channel = useRef<BroadcastChannel | null>(null)
  const operation = useRef('')
  const returnToDex = useRef(back)
  useEffect(() => {
    returnToDex.current = back
  }, [back])
  useEffect(() => {
    const controller = new AbortController()
    const events = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    channel.current = events
    if (events)
      events.onmessage = ({ data }) => {
        if (data?.deleted === card.id) returnToDex.current()
      }
    let timer: number
    async function verify() {
      try {
        const { response } = await playerApi.GET('/v1/player/cards/{id}/original', {
          params: { header: { 'x-player-id': playerId }, path: { id: card.id }, query: { verify: '1' } },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
          parseAs: 'blob',
        })
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) return signIn()
        if (!response.ok) return returnToDex.current()
        timer = window.setTimeout(verify, 10000)
      } catch {
        if (!controller.signal.aborted) returnToDex.current()
      }
    }
    timer = window.setTimeout(verify, 10000)
    return () => {
      controller.abort()
      clearTimeout(timer)
      events?.close()
      channel.current = null
    }
  }, [playerId, card.id, signIn])

  const [step, setStep] = useState<'closed' | 'menu' | 'confirm' | 'deleting' | 'failed'>('closed')
  const tr = (zh: string, en: string) => (english ? en : zh)
  const title = tr('卡片操作', 'Card actions')
  const label = tr('删除卡片', 'Delete card')
  const last = card.copies === 1
  const menu = step === 'menu'
  const busy = step === 'deleting'
  const name = card.identification.commonName[english ? 'en' : 'zh']
  const close = () => (step === 'failed' ? back() : setStep('closed'))

  async function remove() {
    if (busy) return
    setStep('deleting')
    try {
      const { data, error } = await playerApi.DELETE('/v1/player/cards/{id}', {
        params: {
          header: { 'x-player-id': playerId },
          path: { id: card.id },
          query: { confirm: 'delete', copies: card.copies, requestId: operation.current },
        },
        signal: AbortSignal.timeout(20000),
      })
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (error?.code === 'not_found' || error?.code === 'conflict') return back()
      if (!data) throw error
      announceProfileChange(playerId)
      channel.current?.postMessage({ deleted: card.id })
      if (data.remaining && select) select(data.remaining)
      else back()
    } catch {
      setStep('failed')
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={title}
        className={s.more}
        disabled={!art}
        onClick={() => setStep('menu')}
      >
        <svg width="20" height="4" aria-hidden>
          <path fill="currentColor" d="M0 0h4v4H0zM8 0h4v4H8zM16 0h4v4H16z" />
        </svg>
      </button>
      {step !== 'closed' && (
        <Dialog
          key={menu ? 'menu' : 'confirm'}
          className={sheet.sheet + ' ' + (menu ? s.menu : s.confirm)}
          onDismiss={close}
          busy={busy}
          scroll="keyboard"
          aria-label={menu ? title : label}
        >
          <div className={s.consequences}>
            <div className={sheet.summary}>
              <img src={art} alt="" />
              <div>
                <b>{name}</b>
                <span>
                  {last
                    ? card.identification.scientificName
                    : new Date(card.foundOn).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
                        dateStyle: 'medium',
                        timeZone: 'UTC',
                      }) +
                      ' · ' +
                      (card.position
                        ? card.position + '/' + card.copies
                        : tr(card.copies + ' 张卡', card.copies + ' CARDS'))}
                </span>
              </div>
            </div>
            {menu ? (
              <>
                <button className={s.option} type="button" disabled>
                  {tr('反馈', 'Feedback')}
                </button>
                <button
                  className={s.option}
                  type="button"
                  onClick={() => {
                    operation.current = crypto.randomUUID()
                    setStep('confirm')
                  }}
                >
                  {label}
                </button>
              </>
            ) : (
              <>
                <h2>
                  {last
                    ? tr('删除最后一张卡片？', 'Delete your last card?')
                    : tr('删除这张卡片？', 'Delete this card?')}
                </h2>
                <p>
                  {last
                    ? tr(
                        '这张卡片、原照和已保存的地点将永久删除。' + name + '将变回剪影。',
                        'This removes the card, its original photo and any saved location. ' +
                          name +
                          ' will return to a silhouette.',
                      )
                    : tr(
                        '这张卡片、原照和已保存的地点将永久删除。',
                        'This permanently deletes this card, its original photo and its saved location.',
                      )}
                </p>
                <p className={s.note}>
                  {last
                    ? tr(
                        '已获经验、首次发现记录和单独保存的头像都会保留。',
                        'Your XP, first discovery and separate avatar copy will stay.',
                      )
                    : tr(
                        '同种的其他卡片、已获经验和单独保存的头像都会保留。',
                        'Your other cards, earned XP and separate avatar copy will stay.',
                      )}
                </p>
              </>
            )}
          </div>
          {menu ? (
            <button type="button" className={s.text} onClick={close}>
              {tr('取消', 'Cancel')}
            </button>
          ) : (
            <>
              {step === 'failed' && (
                <p role="alert">
                  {tr(
                    '未能确认删除结果，请联网后重试。',
                    'Deletion not confirmed. Reconnect and retry.',
                  )}
                </p>
              )}
              <button type="button" className={sheet.primary} disabled={busy} onClick={close}>
                {step === 'failed' ? tr('返回图鉴', 'BACK TO DEX') : tr('保留卡片', 'KEEP CARD')}
              </button>
              <button type="button" className={s.text} disabled={busy} onClick={remove}>
                {busy ? tr('正在删除…', 'Deleting…') : label}
              </button>
            </>
          )}
        </Dialog>
      )}
    </>
  )
}
