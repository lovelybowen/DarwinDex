import { useEffect } from 'react'
import { Icon } from './icon'
import s from './toast.module.css'

export function Toast({
  message,
  clear,
  tone = 'success',
}: {
  tone?: 'success' | 'error'
  message?: string
  clear: () => void
}) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(clear, tone === 'error' ? 4500 : 2000)
    return () => window.clearTimeout(timer)
  }, [message, clear, tone])

  if (!message) return null
  return (
    <div className={s.host} role={tone === 'error' ? 'alert' : 'status'} aria-atomic="true">
      <div className={s.toast} data-tone={tone}>
        <Icon name={tone === 'error' ? 'warning' : 'check'} />
        {message}
      </div>
    </div>
  )
}
