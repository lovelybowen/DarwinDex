import { Icon } from '@darwindex/ui/icon'
import { useEffect, useRef, useState } from 'react'
import s from './navigation.module.css'

type Menu = 'language' | 'sections'

export function Navigation({
  zh,
  choose,
  home = false,
  returnLabel,
}: {
  zh: boolean
  choose: (zh: boolean) => void
  home?: boolean
  returnLabel?: string
}) {
  const prefix = home ? '' : '/'
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState('')
  const [menu, setMenu] = useState<Menu>()
  const nav = useRef<HTMLElement>(null)
  const language = useRef<HTMLButtonElement>(null)
  const sections = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const targets = home ? ['faq', 'collection', 'how'].map((id) => document.getElementById(id)!) : []
    function trackSection() {
      setScrolled(window.scrollY > 8)
      const line = nav.current!.getBoundingClientRect().bottom + 24
      setActive(targets.find((target) => target.getBoundingClientRect().top <= line)?.id ?? '')
    }
    trackSection()
    window.addEventListener('scroll', trackSection, { passive: true })
    window.addEventListener('resize', trackSection)
    return () => {
      window.removeEventListener('scroll', trackSection)
      window.removeEventListener('resize', trackSection)
    }
  }, [home])

  function close() {
    if (menu) (menu === 'language' ? language : sections).current?.focus()
    setMenu(undefined)
  }

  useEffect(() => {
    if (!menu) return
    const dismiss = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setMenu(undefined)
    }
    const resize = () => setMenu(undefined)
    document.getElementById(menu)?.querySelector<HTMLElement>('button,a')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('resize', resize)
    }
  }, [menu])

  const languageLabel = zh ? '切换语言（当前为简体中文）' : 'Change language (currently English)'
  const links = (
    <>
      <a
        href={prefix + '#how'}
        aria-current={active === 'how' ? 'location' : undefined}
        onClick={() => setMenu(undefined)}
      >
        {zh ? '玩法介绍' : 'How It Works'}
      </a>
      <a
        href={prefix + '#collection'}
        aria-current={active === 'collection' ? 'location' : undefined}
        onClick={() => setMenu(undefined)}
      >
        {zh ? '精选收藏' : 'Collection'}
      </a>
      <a
        href={prefix + '#faq'}
        aria-current={active === 'faq' ? 'location' : undefined}
        onClick={() => setMenu(undefined)}
      >
        {zh ? '常见问题' : 'FAQ'}
      </a>
    </>
  )
  return (
    <header className={s.header} data-home={home} data-solid={scrolled || !!menu}>
      <nav
        aria-label={zh ? '主导航' : 'Main navigation'}
        ref={nav}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
          if (!menu || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
          const items = Array.from(
            document.getElementById(menu)!.querySelectorAll<HTMLElement>('button,a'),
          )
          const index = items.indexOf(e.target as HTMLElement)
          if (index === -1) return
          e.preventDefault()
          items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]!.focus()
        }}
      >
        {returnLabel && (
          <button aria-label={returnLabel} title={returnLabel} onClick={() => window.close()}>
            <Icon name="back" />
          </button>
        )}
        <a href={prefix + '#top'} onClick={() => setMenu(undefined)}>
          <img src="/brand.svg" alt="DarwinDex" />
        </a>
        <div className={s.links}>{links}</div>
        <button
          ref={language}
          aria-label={languageLabel}
          title={languageLabel}
          aria-controls="language"
          aria-expanded={menu === 'language'}
          onClick={() => setMenu(menu === 'language' ? undefined : 'language')}
        >
          <Icon name="globe" />
        </button>
        <button
          className={s.toggle}
          ref={sections}
          aria-label={zh ? '导航菜单' : 'Navigation menu'}
          aria-controls="sections"
          aria-expanded={menu === 'sections'}
          onClick={() => setMenu(menu === 'sections' ? undefined : 'sections')}
        >
          <svg width="22" height="22" aria-hidden="true" fill="currentColor">
            <path
              d={
                menu === 'sections'
                  ? 'M2 2h4v4h3v3h4V6h3V2h4v4h-4v3h-3v4h3v3h4v4h-4v-4h-3v-3H9v3H6v4H2v-4h4v-3h3V9H6V6H2z'
                  : 'M1 3h20v3H1zM1 10h20v3H1zM1 17h20v3H1z'
              }
            />
          </svg>
        </button>
        <div className={s.popup} id="language" hidden={menu !== 'language'}>
          <button
            lang="en"
            aria-pressed={!zh}
            onClick={() => {
              choose(false)
              close()
            }}
          >
            English
            <Icon name="check" />
          </button>
          <button
            lang="zh-CN"
            aria-pressed={zh}
            onClick={() => {
              choose(true)
              close()
            }}
          >
            简体中文
            <Icon name="check" />
          </button>
        </div>
        <div className={s.popup} id="sections" hidden={menu !== 'sections'}>
          {links}
        </div>
      </nav>
    </header>
  )
}
