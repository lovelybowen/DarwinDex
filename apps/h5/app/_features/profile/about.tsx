import { useEffect, useLayoutEffect, useRef } from 'react'
import { Icon } from '../../_ui/icon'
import { Handheld } from '../../_ui/handheld'
import a from './about.module.css'

type Text = (zh: string, en: string) => string

export type DocumentReturn = {
  owner: string
  tag: string
  path: string
}

type Reading = {
  tr: Text
  restore?: string
  remember: (path: string) => void
}

function Documents({ tr, restore, remember }: Reading) {
  const target = useRef<HTMLAnchorElement>(null)
  const clicked = useRef<HTMLAnchorElement | null>(null)
  useLayoutEffect(() => {
    const link = target.current
    if (!link) return
    link.focus()
    const panel = link.closest('nav')
    if (!panel) return
    const observer = new ResizeObserver(() => {
      if (document.activeElement === link) link.scrollIntoView({ block: 'nearest' })
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function hide() {
      const link = clicked.current
      if (link && document.activeElement === link) remember(link.pathname.slice(1))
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
  }, [remember])
  const links = [
    ['credits', 'paw', tr('来源与署名', 'Credits & Attribution')],
    ['privacy', 'shield', tr('隐私政策', 'Privacy Policy')],
    ['terms', 'book', tr('用户协议', 'Terms of Use')],
  ] as const
  return links.map(([path, icon, title]) => (
    <a
      key={path}
      ref={restore === path ? target : undefined}
      href={
        new URL(
          '/' + path + '#about',
          process.env.NEXT_PUBLIC_WEBSITE_URL || 'https://www.darwindex.app/',
        ).href
      }
      target="_blank"
      rel="noopener noreferrer"
      aria-label={title}
      onClick={(e) => {
        clicked.current = e.currentTarget
        e.currentTarget.focus({ preventScroll: true })
      }}
    >
      <Icon name={icon} />
      {path === 'credits'
        ? tr('署名', 'Credits')
        : path === 'privacy'
          ? tr('隐私政策', 'Privacy')
          : tr('用户协议', 'Terms')}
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
          {tr('返回档案', 'BACK TO PROFILE')}
        </button>
      }
    >
      <div className={a.about}>
        <div className={a.cover}>
          <img className={a.forest} src="/forest-encounter.webp" width="1024" height="1536" alt="" />
          <img className={a.brand} src="/brand.svg" width="246" height="52" alt="DarwinDex" />
          <span className={a.version}>{tr('版本 1.0', 'Version 1.0')}</span>
        </div>
        <div className={a.intro}>
          <p>
            {tr(
              '拍下身边的动物，收集像素卡片。把每一次相遇都收进图鉴。',
              'Photograph animals and collect pixel cards for your Dex.',
            )}
          </p>
          <p>
            {tr(
              '物种识别结果仅供参考。游戏评分反映收集难度，与物种保护等级无关。',
              'IDs are estimates. Ratings reflect collection difficulty, not conservation status.',
            )}
          </p>
        </div>
        <nav aria-label={tr('相关文档', 'Documents')}>
          <Documents tr={tr} {...reading} />
        </nav>
      </div>
    </Handheld>
  )
}
