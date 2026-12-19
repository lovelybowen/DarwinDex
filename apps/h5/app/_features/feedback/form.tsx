import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../_ui/dialog'
import { Handheld } from '../../_ui/handheld'
import { Icon } from '../../_ui/icon'
import sheet from '../../_ui/card-sheet.module.css'
import { playerApi } from '../auth'
import { compress, type Attachment } from './images'
import s from './feedback.module.css'

export type FeedbackCard = {
  id: string
  name?: string
  art?: string
  foundOn?: string
  revoked?: () => void
}

type Props = {
  playerId: string
  english: boolean
  signIn: () => void
  back: () => void
  card?: FeedbackCard
  suspended: boolean
}

export function Feedback({ playerId, english, signIn, back, card, suspended }: Props) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [message, setMessage] = useState('')
  const [images, setImages] = useState<Attachment[]>([])
  const [preview, select] = useState<number>()
  const [phase, setPhase] = useState<'editing' | 'preparing' | 'sending' | 'failed' | 'sent'>('editing')
  const [warning, warn] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const request = useRef('')
  const uploaded = useRef(new WeakMap<Attachment, string>())
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    if (suspended) return
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [suspended])
  const busy = phase === 'preparing' || phase === 'sending'
  const count = Array.from(message).length
  const valid = !!message.trim() && count <= 500
  const title = tr('反馈', 'Feedback')
  const limit = tr('请先移除一张图片再选择。', 'Remove a picture before adding another.')
  function edit() {
    request.current = ''
    warn('')
    setPhase('editing')
  }
  function update(next: Attachment[]) {
    edit()
    setImages(next)
    select(undefined)
  }
  async function choose(files: File[]) {
    if (!files.length || busy) return
    if (preview === undefined ? images.length + files.length > 5 : files.length > 1) return warn(limit)
    setPhase('preparing')
    try {
      const selected: Attachment[] = []
      for (const file of files) selected.push(await compress(file))
      const next = images.slice()
      next.splice(preview ?? images.length, preview === undefined ? 0 : 1, ...selected)
      update(next)
    } catch {
      warn(tr('无法读取图片，请换一张。', 'Cannot read this image. Choose another.'))
      setPhase('editing')
    }
  }
  async function send() {
    if (!valid || busy) return
    setPhase('sending')
    warn('')
    const lifetimeSignal = lifetime.current!.signal
    const options = () => ({
      params: { header: { 'x-player-id': playerId } },
      signal: AbortSignal.any([lifetimeSignal, AbortSignal.timeout(20000)]),
    })
    try {
      const attachments: string[] = []
      for (const image of images) {
        let id = uploaded.current.get(image)
        if (!id) {
          const { data, error } = await playerApi.POST('/v1/player/feedback-attachments', {
            ...options(),
            body: { jpeg: image.src.slice('data:image/jpeg;base64,'.length) },
          })
          if (!data) throw error
          id = data.id
          uploaded.current.set(image, id)
        }
        attachments.push(id)
      }
      request.current ||= crypto.randomUUID()
      const { data, error } = await playerApi.POST('/v1/player/feedback', {
        ...options(),
        body: { message, attachments, requestId: request.current, cardId: card?.id },
      })
      if (!data) {
        if (error?.code === 'invalid_request') uploaded.current = new WeakMap()
        throw error
      }
      setPhase('sent')
    } catch (error) {
      if (lifetimeSignal.aborted) return setPhase('failed')
      if (error && typeof error === 'object' && 'code' in error) {
        if (error.code === 'unauthorized' || error.code === 'forbidden') return signIn()
        if (error.code === 'not_found' && card) {
          card.revoked?.()
          return back()
        }
      }
      setPhase('failed')
    }
  }
  const thumbnails = (
    <div className={s.images}>
      {images.map(({ src }, i) => (
        <button
          type="button"
          key={i}
          disabled={busy}
          aria-label={tr('图片 ', 'Image ') + (i + 1)}
          onClick={() => select(i)}
        >
          <img src={src} alt="" />
        </button>
      ))}
      {preview === undefined && images.length < 5 && (
        <button
          type="button"
          disabled={busy}
          aria-label={tr('选择图片', 'Add images')}
          onClick={() => picker.current?.click()}
        >
          +
        </button>
      )}
    </div>
  )
  const status = warning ? (
    <p role="alert">{warning}</p>
  ) : phase === 'preparing' ? (
    <p role="status">{tr('正在处理图片…', 'Preparing images…')}</p>
  ) : null
  const dialog = sheet.sheet + ' ' + s.form + (card && !card.art ? ' ' + s.hiddenCard : '')
  if (phase === 'sent')
    return suspended ? null : (
      <Dialog className={dialog + ' ' + s.sent} aria-label={title} onDismiss={back} scroll="keyboard">
        <Icon name="check" />
        <h2>{tr('已收到反馈', 'Thank you!')}</h2>
        <p role="status">{tr('你的意见能帮助我们改进。', 'Your feedback has been sent.')}</p>
        <button type="button" className={sheet.primary} onClick={back}>
          {tr('关闭', 'CLOSE')}
        </button>
      </Dialog>
    )
  return (
    <>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple={preview === undefined}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          void choose(files)
        }}
      />
      {suspended ? null : preview !== undefined ? (
        <Dialog
          key="preview"
          className={s.preview}
          aria-label={tr('附件', 'Attachments')}
          busy={busy}
          onDismiss={() => select(undefined)}
        >
          <Handheld
            english={english}
            title={tr('附件', 'ATTACHMENTS')}
            secondary={
              <button type="button" disabled={busy} onClick={() => picker.current?.click()}>
                {tr('更换图片', 'Replace image')}
              </button>
            }
            primary={
              <button type="button" data-key="neutral" disabled={busy} onClick={() => select(undefined)}>
                {tr('返回反馈', 'BACK TO FEEDBACK')}
              </button>
            }
          >
            <div className={s.pad}>
              <div className={s.line}>
                {tr('已选图片', 'Selected image')}
                <span>
                  {preview + 1}
                  {tr(' / ', ' of ')}
                  {images.length}
                </span>
              </div>
              <img
                className={s.media}
                src={images[preview]!.src}
                alt={tr('放大预览', 'Enlarged preview')}
              />
              {thumbnails}
              {status}
              <button
                className={s.remove}
                type="button"
                disabled={busy}
                onClick={() => update(images.filter((_, i) => i !== preview))}
              >
                {tr('移除图片', 'REMOVE IMAGE')}
              </button>
              <p className={s.sub}>
                {tr(
                  '移除附件不会删除设备上的图片。',
                  'Removing this attachment keeps the image on your device.',
                )}
              </p>
            </div>
          </Handheld>
        </Dialog>
      ) : (
        <Dialog
          key="form"
          aria-label={title}
          className={dialog}
          busy={busy}
          onDismiss={back}
          scroll="keyboard"
        >
          <h2>{title}</h2>
          {card && (
            <div className={card.art ? sheet.summary + ' ' + s.card : undefined}>
              {card.art && <img src={card.art} alt="" />}
              <div>
                {card.art && <b>{card.name}</b>}
                {card.art &&
                  new Date(card.foundOn!).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
                    month: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })}
                {card.art ? ' · ' : ''}
                {tr('卡片反馈', 'Card feedback')}
              </div>
            </div>
          )}
          <label>
            {tr('有需要改进的地方吗？', 'What can we improve?')}
            <textarea
              required
              disabled={busy}
              value={message}
              aria-invalid={count > 500}
              placeholder={tr('请输入你的意见…', 'Write a message…')}
              onChange={(event) => {
                edit()
                setMessage(event.target.value)
              }}
            />
          </label>
          <div className={s.line + ' ' + s.sub}>
            <span>{tr('需输入说明', 'Message required')}</span>
            <span role={count > 500 ? 'alert' : undefined}>{count}/500</span>
          </div>
          <p>
            {tr('图片', 'Images')} · {images.length}/5
          </p>
          {thumbnails}
          <p className={s.sub}>
            {images.length === 5
              ? limit
              : tr(
                  '只发送你选择的图片。请勿在图片中包含私人信息。',
                  'Only images you choose are sent. Avoid private details in screenshots.',
                )}
          </p>
          {status}
          {phase === 'failed' && (
            <p role="alert">
              {tr(
                '发送失败，说明和图片已保留。请联网后重试。',
                'Couldn’t send. Your message and images are still here.',
              )}
            </p>
          )}
          <button type="button" className={sheet.primary} disabled={!valid || busy} onClick={send}>
            {phase === 'sending'
              ? tr('正在发送…', 'SENDING…')
              : phase === 'failed'
                ? tr('重试', 'TRY AGAIN')
                : tr('发送反馈', 'SEND FEEDBACK')}
          </button>
          <button className={s.cancel} type="button" disabled={busy} onClick={back}>
            {tr('取消', 'Cancel')}
          </button>
        </Dialog>
      )}
    </>
  )
}
