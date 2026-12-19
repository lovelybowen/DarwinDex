import { useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  className?: string
  onDismiss: () => void
  busy?: boolean
  scroll?: 'top' | 'keyboard'
} & ({ 'aria-label': string } | { 'aria-labelledby': string })

export function Dialog({ children, onDismiss, busy, scroll, ...props }: Props) {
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
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onDismiss()
      }}
    >
      {children}
    </dialog>
  )
}
