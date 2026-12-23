import { Loading } from './loading'
import type { ReactNode } from 'react'

type Props =
  | { state: 'loading'; children: string; className?: string }
  | { state: 'empty'; children: ReactNode; className?: string }
  | { state: 'error'; children?: string; retry: () => void; label: string; className?: string }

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
    <>
      {props.children && <p role="alert">{props.children}</p>}
      <button type="button" className={props.className} onClick={props.retry}>
        {props.label}
      </button>
    </>
  )
}
