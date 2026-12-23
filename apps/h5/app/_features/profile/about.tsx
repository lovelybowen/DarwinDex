import { useEffect, useLayoutEffect, useRef } from 'react'
import { catSrc } from '../../_ui/animal-art'
import { Icon } from '../../_ui/icon'
import { Handheld } from '../../_ui/handheld'
import s from './profile.module.css'
import a from './about.module.css'

type Text = (zh: string, en: string) => string

export type DocumentReturn = {
  owner: string
  tag: string
  source: 'settings' | 'about'
  path: string
}

type Reading = {
  tr: Text
  restore?: string
  remember: (source: DocumentReturn['source'], path: string) => void
}

export function Documents({ tr, about = false, restore, remember }: Reading & { about?: boolean }) {
  const target = useRef<HTMLAnchorElement>(null)
  const clicked = useRef<HTMLAnchorElement | null>(null)
  useLayoutEffect(() => {
    const link = target.current
    if (!link) return
    link.focus()
    const panel = link.closest('section')
    if (!panel) return
    const observer = new ResizeObserver(() => {
      if (document.activeElement === link) link.scrollIntoView({ block: 'nearest' })
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])

  const source = about ? 'about' : 'settings'
  useEffect(() => {
    function hide() {
      const link = clicked.current
      if (link && document.activeElement === link) remember(source, link.pathname.slice(1))
    }
    function visibility() {
      if (document.hidden) hide()
    }
    window.addEventListener('pagehide', hide, true)
    document.addEventListener('visibilitychange', visibility, true)
    return () => {
      window.removeEventListener('pagehide', hide, true)
      document.removeEventListener('visibilitychange', visibility, true)
    }
  }, [remember, source])
  const links = [
    ['privacy', tr('隐私政策', 'Privacy Policy')],
    ['terms', tr('用户协议', 'Terms of Use')],
  ]
  if (about) links.unshift(['credits', tr('来源与署名', 'Credits & Attribution')])
  return links.map(([path, title]) => (
    <a
      key={path}
      ref={restore === path ? target : undefined}
      href={
        new URL(
          '/' + path + '#' + source,
          process.env.NEXT_PUBLIC_WEBSITE_URL || 'https://www.darwindex.app/',
        ).href
      }
      target="_blank"
      rel="noopener noreferrer"
      className={s.row + ' ' + a.link}
      onClick={(e) => {
        clicked.current = e.currentTarget
        e.currentTarget.focus({ preventScroll: true })
      }}
    >
      {title}
      <span aria-hidden="true" />
    </a>
  ))
}

export function About({
  english,
  tr,
  back,
  ...reading
}: Reading & { english: boolean; back: () => void }) {
  return (
    <Handheld
      english={english}
      title={tr('关于', 'ABOUT')}
      primary={
        <button type="button" data-key="neutral" onClick={back}>
          <Icon name="back" />
          {tr('返回个人资料', 'BACK TO PROFILE')}
        </button>
      }
    >
      <div className={a.about}>
        <img className={a.cat} src={catSrc} alt="" />
        <img className={a.brand} src="/brand.svg" alt="DarwinDex" />
        <p>{tr('发现真实动物，建立你的像素图鉴。', 'Discover real animals. Build your pixel Dex.')}</p>
        <div className={s.panel}>
          <Documents tr={tr} about {...reading} />
        </div>
        <small>{tr('版本 1.0 · 仅限成年人', 'Version 1.0 · For adults')}</small>
        <small>
          {tr(
            '物种识别结果仅供参考。游戏评分表示收集难度，与物种保护等级无关。',
            'Species identifications are estimates. Game ratings describe collection difficulty, not conservation status.',
          )}
        </small>
      </div>
    </Handheld>
  )
}
