import sheet from '../../_ui/card-sheet.module.css'
import { useEffect, useRef } from 'react'
import { Countdown } from './countdown'
import s from './discard-dialog.module.css'

export function DiscardDialog({
  english,
  name,
  scientificName,
  art,
  left,
  pending,
  failed,
  cancel,
  confirm,
}: {
  english: boolean
  name: string
  scientificName: string
  art?: string
  left: number
  pending: boolean
  failed: boolean
  cancel: () => void
  confirm: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const error = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (failed) error.current?.scrollIntoView({ block: 'nearest' })
  }, [failed])
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    keep.current?.focus({ preventScroll: true })
    if (keep.current?.matches(':focus-visible')) keep.current.scrollIntoView({ block: 'nearest' })
    else element.scrollTop = 0
    return () => element.close()
  }, [])
  function back() {
    if (pending) return
    dialog.current?.close()
    cancel()
  }
  return (
    <dialog
      ref={dialog}
      className={sheet.sheet}
      aria-labelledby="discard-title"
      aria-describedby="consequences no-return"
      onCancel={(event) => {
        event.preventDefault()
        back()
      }}
    >
      <div className={sheet.summary}>
        <img src={art} alt="" />
        <div>
          <b>{name}</b>
          <i>{scientificName}</i>
        </div>
      </div>
      <h2 id="discard-title">{tr('丢弃这张卡片？', 'Discard this card?')}</h2>
      <p id="consequences">
        {tr(
          '本次观察、卡片、原照和已保存的发现地点都将永久删除。',
          'You’ll permanently lose this observation, card, original photo and any saved location.',
        )}
      </p>
      <p id="no-return" className={s.warning}>
        {tr('本次扫描不返还次数。', 'This scan won’t be refunded.')}
      </p>
      <Countdown left={left} english={english} />
      {failed && left > 0 && (
        <p ref={error} className={s.failure} role="alert">
          {tr('丢弃未确认，请联网后重试。', 'Discard not confirmed. Reconnect and retry.')}
        </p>
      )}
      <button ref={keep} type="button" className={sheet.primary} disabled={pending} onClick={back}>
        {tr('返回卡片', 'BACK TO CARD')}
      </button>
      <button type="button" className={s.confirm} disabled={pending || !left} onClick={confirm}>
        {pending ? tr('正在核对…', 'Checking…') : tr('丢弃卡片', 'Discard card')}
      </button>
    </dialog>
  )
}
