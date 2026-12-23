import type { ReactElement, ReactNode, Ref } from 'react'
import s from '@darwindex/ui/handheld.module.css'

type Controls = {
  english: boolean
  title: string | ReactElement
  blocked?: boolean
  contentRef?: Ref<HTMLDivElement>
  children: ReactNode
  primary: ReactNode
  secondary?: ReactNode
  headerAction?: ReactNode
}

export function Handheld({
  english,
  title,
  blocked = false,
  contentRef,
  children,
  primary,
  secondary,
  headerAction,
}: Controls) {
  const status = blocked ? (english ? 'Interrupted' : '操作中断') : english ? 'Available' : '可操作'
  return (
    <main className={s.shell} lang={english ? 'en' : 'zh-CN'}>
      <header className={s.header}>
        <span className={s.lamp} role="img" aria-label={status} data-blocked={blocked} />
        {typeof title === 'string' ? <b>{title}</b> : title}
        {headerAction}
        <span className={s.lamp} aria-hidden data-blocked={blocked} />
      </header>
      <div ref={contentRef} className={s.content}>
        {children}
      </div>
      <footer className={s.footer} data-secondary={!!secondary}>
        {secondary}
        {primary}
        <span className={s.vents} aria-hidden />
      </footer>
    </main>
  )
}
