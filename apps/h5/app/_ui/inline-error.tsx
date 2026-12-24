import type { ReactNode } from 'react'
import { Icon } from './icon'
import s from './inline-error.module.css'

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <p className={s.message} role="alert">
      <Icon name="warning" />
      <span>{children}</span>
    </p>
  )
}
