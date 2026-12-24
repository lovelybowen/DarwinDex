import { useLayoutEffect, useRef, type ReactNode } from 'react'
import s from './dialog-heading.module.css'

type Props = {
  children: ReactNode
  className?: string
  onDismiss: () => void
  busy?: boolean
  dismissOnBackdrop?: boolean
  scroll?: 'top' | 'keyboard'
} & ({ 'aria-label': string } | { 'aria-labelledby': string })

export function Dialog({ children, onDismiss, busy, scroll, dismissOnBackdrop, ...props }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    const focus = scroll === 'keyboard' && panel.querySelector(':focus-visible')
    if (focus) focus.scrollIntoView({ block: 'nearest' })
    else if (scroll) panel.scrollTop = 0
    return () => panel.close()
  }, [scroll])

  return (
    <dialog
      {...props}
      ref={dialog}
      onClick={(event) => {
        if (!dismissOnBackdrop || busy || event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        const { clientX, clientY } = event
        if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) onDismiss()
      }}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onDismiss()
      }}
    >
      {children}
    </dialog>
  )
}

export function DialogHeading({
  id,
  children,
  close,
  busy,
  english,
}: {
  id: string
  children: ReactNode
  close: () => void
  busy?: boolean
  english: boolean
}) {
  return (
    <div className={s.heading}>
      <h2 id={id}>{children}</h2>
      <button type="button" onClick={close} disabled={busy} aria-label={english ? 'Close' : '关闭'}>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="24" height="24" fill="currentColor">
          <path d="M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z" />
        </svg>
      </button>
    </div>
  )
}
