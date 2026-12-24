import { InlineError } from './inline-error'
import s from './inline-error.module.css'
import { Loading } from './loading'
import type { ReactNode } from 'react'

type Props =
  | { state: 'loading'; children: string; className?: string }
  | { state: 'empty'; children: ReactNode; className?: string }
  | { state: 'error'; children: string; retry: () => void; label: string }

export function ReadFeedback(props: Props) {
  if (props.state === 'loading') return <Loading className={props.className}>{props.children}</Loading>
  if (props.state === 'empty') {
    const Tag = typeof props.children === 'string' ? 'p' : 'div'
    return (
      <Tag role="status" className={props.className}>
        {props.children}
      </Tag>
    )
  }
  return (
    <div className={s.failure}>
      <InlineError>{props.children}</InlineError>
      <button type="button" className={s.retry} onClick={props.retry}>
        {props.label}
      </button>
    </div>
  )
}
