import { useRef, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './base/dialog'

export function Modal({
  title,
  close,
  children,
  className,
  finalFocus,
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
  finalFocus?: boolean
}) {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        ref={popup}
        finalFocus={finalFocus}
        className={className}
        showCloseButton={false}
        initialFocus={() =>
          popup.current?.querySelector<HTMLButtonElement>('[data-cancel]:enabled') ?? true
        }
      >
        <DialogHeader className="border-b pb-4">
          <DialogTitle className="text-lg font-semibold tracking-tight">{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
