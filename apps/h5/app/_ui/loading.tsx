import { Icon } from '@darwindex/ui/icon'
import s from './loading.module.css'

type Props = {
  children: string
  placement?: 'page' | 'section'
  className?: string
}

// Mount only while a request is pending. Callers retain control of actions and cancellation.
export function Loading({ children, placement = 'section', className }: Props) {
  const page = placement === 'page'
  return (
    <div role="status" className={[s.loading, s[placement], className].filter(Boolean).join(' ')}>
      <span className={s.prints} aria-hidden>
        {[0, 1, 2, 3, 4].map((step) => (
          <span key={step} className={s.step}>
            <Icon name="paw" />
            <svg viewBox="0 0 20 20" fill="currentColor">
              <path d="M9 1h2v9h2V8h2V6h3v3h-2v2h-2v2h-3v5H9v-5H6v-2H4V9H2V6h3v2h2v2h2z" />
            </svg>
            <svg viewBox="0 0 20 20" fill="currentColor">
              <path d="M7 2h2v13H7v1H3v-2H2V9h1V7h1V5h1V4h2zM11 2h2v2h2v1h1v2h1v2h1v5h-1v2h-4v-1h-2zM4 17h3v2H4zM13 17h3v2h-3z" />
            </svg>
          </span>
        ))}
      </span>
      <span className={page ? s.srOnly : undefined}>{children}</span>
    </div>
  )
}
