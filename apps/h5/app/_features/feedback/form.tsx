import { InlineError } from '../../_ui/inline-error'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog, DialogHeading } from '../../_ui/dialog'
import { Icon } from '../../_ui/icon'
import sheet from '../../_ui/card-sheet.module.css'
import { playerApi } from '../auth'
import { compress, type Attachment } from './images'
import s from './feedback.module.css'

type Props = {
  playerId: string
  english: boolean
  signIn: () => void
  back: () => void
  sent: () => void
  suspended: boolean
}

export function Feedback({ playerId, english, signIn, back, sent, suspended }: Props) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [message, setMessage] = useState('')
  const [images, setImages] = useState<Attachment[]>([])
  const [preview, select] = useState<number>()
  const [phase, setPhase] = useState<'editing' | 'preparing' | 'sending' | 'failed'>('editing')
  const [warning, warn] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const origin = useRef<{ index: number; scroll: number } | undefined>(undefined)
  useLayoutEffect(() => {
    if (preview !== undefined || !content.current || !origin.current) return
    const { index, scroll } = origin.current
    origin.current = undefined
    content.current.scrollTop = scroll
    const buttons = content.current.querySelectorAll<HTMLButtonElement>('button')
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true })
  }, [preview, suspended])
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
  const limit = tr('最多添加 5 张图片。', 'You can add up to 5 images.')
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
    warn('')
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
        body: { message, attachments, requestId: request.current },
      })
      if (!data) {
        if (error?.code === 'invalid_request') uploaded.current = new WeakMap()
        throw error
      }
      if (!lifetimeSignal.aborted) sent()
    } catch (error) {
      if (lifetimeSignal.aborted) return setPhase('failed')
      if (error && typeof error === 'object' && 'code' in error) {
        if (error.code === 'unauthorized' || error.code === 'forbidden') return signIn()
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
          aria-pressed={preview === undefined ? undefined : preview === i}
          onClick={() => {
            if (content.current) origin.current = { index: i, scroll: content.current.scrollTop }
            select(i)
          }}
        >
          <img src={src} alt="" />
        </button>
      ))}
      {preview === undefined && images.length < 5 && (
        <button
          type="button"
          disabled={busy}
          className={s.add}
          aria-label={tr('选择图片', 'Add images')}
          onClick={() => picker.current?.click()}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" width="24" height="24" fill="currentColor">
            <path d="M9 2h2v7h7v2h-7v7H9v-7H2V9h7z" />
          </svg>
        </button>
      )}
    </div>
  )
  const status = warning ? (
    <InlineError>{warning}</InlineError>
  ) : phase === 'preparing' ? (
    <p role="status">{tr('正在处理图片…', 'Preparing images…')}</p>
  ) : null
  const dialog = sheet.sheet + ' ' + s.form
  const closePreview = () => select(undefined)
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
          className={dialog + ' ' + s.preview}
          aria-labelledby="attachment-title"
          busy={busy}
          onDismiss={closePreview}
        >
          <DialogHeading id="attachment-title" english={english} close={closePreview} busy={busy}>
            {tr('图片预览', 'Preview')} {preview + 1}/{images.length}
          </DialogHeading>
          <div className={s.content}>
            <img
              className={s.media}
              src={images[preview]!.src}
              alt={tr('放大预览', 'Enlarged preview')}
            />
            <div>
              {thumbnails}
              <p className={s.sub}>
                {tr('移除不会删除设备上的原图。', 'The original stays on your device.')}
              </p>
            </div>
          </div>
          <div className={s.actions}>
            {status}
            <div className={s.tools}>
              <button
                className={s.remove}
                aria-label={tr('移除图片', 'REMOVE IMAGE')}
                type="button"
                disabled={busy}
                onClick={() => update(images.filter((_, i) => i !== preview))}
              >
                {tr('移除图片', 'Remove')}
              </button>
              <button
                type="button"
                aria-label={tr('更换图片', 'Replace image')}
                disabled={busy}
                onClick={() => picker.current?.click()}
              >
                {tr('更换图片', 'Replace')}
              </button>
            </div>
          </div>
        </Dialog>
      ) : (
        <Dialog
          key="form"
          aria-labelledby="feedback-title"
          className={dialog}
          busy={busy}
          onDismiss={back}
        >
          <DialogHeading id="feedback-title" english={english} close={back} busy={busy}>
            <Icon name="feedback" />
            {tr('反馈', 'Feedback')}
          </DialogHeading>
          <div className={s.content} ref={content}>
            <div>
              <div className={s.line}>
                <label htmlFor="feedback-message">{tr('反馈内容', 'Message')}</label>
                <span id="feedback-count" role={count > 500 ? 'alert' : undefined}>
                  {count}/500
                </span>
              </div>
              <textarea
                id="feedback-message"
                required
                disabled={busy}
                value={message}
                aria-describedby="feedback-count"
                aria-invalid={count > 500}
                placeholder={tr('描述你遇到的问题或建议…', 'Describe a problem or share an idea…')}
                onChange={(event) => {
                  edit()
                  setMessage(event.target.value)
                }}
              />
            </div>
            <div>
              <div className={s.line}>
                <div>
                  {tr('图片', 'Images')} · {images.length}/5
                </div>
                <span>{tr('选填', 'Optional')}</span>
              </div>
              {thumbnails}
              <p className={s.sub}>
                {images.length === 5
                  ? tr('已选满 5 张，移除后可再添加。', 'Remove an image to add another.')
                  : tr('请避免在图片中透露个人信息。', 'Keep personal details out of images.')}
              </p>
            </div>
          </div>
          <div className={s.actions}>
            {status}
            {phase === 'failed' && (
              <InlineError>
                {tr('发送失败，内容已保留，请重试。', 'Couldn’t send. Your draft is still here.')}
              </InlineError>
            )}
            <button type="button" className={sheet.primary} disabled={!valid || busy} onClick={send}>
              {phase === 'sending'
                ? tr('正在发送…', 'SENDING…')
                : phase === 'failed'
                  ? tr('重试', 'TRY AGAIN')
                  : tr('发送反馈', 'SEND FEEDBACK')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
