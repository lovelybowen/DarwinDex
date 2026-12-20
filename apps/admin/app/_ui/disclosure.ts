import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'

export function useDisclosure<T extends HTMLElement>() {
  const [open, setOpen] = useState(false)
  const root = useRef<T>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
  }
  function onBlur(event: FocusEvent) {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }
  return { root, trigger, open, close, toggle: () => setOpen((value) => !value), onKeyDown, onBlur }
}
