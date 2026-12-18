import type { ReactNode } from 'react'
import s from './handheld.module.css'

type Controls = {
  english: boolean
  title: string
  blocked?: boolean
  children: ReactNode
  primary: ReactNode
  secondary?: ReactNode
}

export function Handheld({ english, title, blocked = false, children, primary, secondary }: Controls) {
  const status = blocked ? (english ? 'Interrupted' : '操作中断') : english ? 'Available' : '可操作'
  return (
    <main className={s.shell} lang={english ? 'en' : 'zh-CN'}>
      <header className={s.header}>
        <span className={s.lamp} role="img" aria-label={status} data-blocked={blocked} />
        <b>{title}</b>
        <span className={s.lamp} aria-hidden data-blocked={blocked} />
      </header>
      <div className={s.content}>{children}</div>
      <footer className={s.footer} data-secondary={!!secondary}>
        {secondary}
        {primary}
        <span className={s.vents} aria-hidden />
      </footer>
    </main>
  )
}
