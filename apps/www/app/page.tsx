'use client'

import action from '@darwindex/ui/action.module.css'
import { prefersChinese, saveLanguage } from '@darwindex/design/language'
import { useEffect, useRef, useState } from 'react'
import { Collection } from './_features/collection'
import { Faq } from './_features/faq'
import { Demo } from './_features/demo'
import s from './home.module.css'

type Menu = 'language' | 'sections'

function Navigation({ zh, choose }: { zh: boolean; choose: (zh: boolean) => void }) {
  const [menu, setMenu] = useState<Menu>()
  const nav = useRef<HTMLElement>(null)
  const language = useRef<HTMLButtonElement>(null)
  const sections = useRef<HTMLButtonElement>(null)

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

  const links = (
    <>
      <a href="#how" onClick={() => setMenu(undefined)}>
        {zh ? '玩法介绍' : 'How It Works'}
      </a>
      <a href="#collection" onClick={() => setMenu(undefined)}>
        {zh ? '精选收藏' : 'Collection'}
      </a>
      <a href="#faq" onClick={() => setMenu(undefined)}>
        {zh ? '常见问题' : 'FAQ'}
      </a>
    </>
  )
  return (
    <header className={s.header}>
      <nav
        ref={nav}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
        }}
      >
        <a href="#how" onClick={() => setMenu(undefined)}>
          <img src="/brand.svg" alt="DarwinDex" />
        </a>
        <div className={s.links}>{links}</div>
        <button
          ref={language}
          aria-controls="language"
          aria-expanded={menu === 'language'}
          onClick={() => setMenu(menu === 'language' ? undefined : 'language')}
        >
          {zh ? '简体中文' : 'English'} <span aria-hidden="true">▼</span>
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
          </button>
        </div>
        <div className={s.popup} id="sections" hidden={menu !== 'sections'}>
          {links}
        </div>
      </nav>
    </header>
  )
}

function Entry({ zh }: { zh: boolean }) {
  const free = zh ? '免费体验' : 'Free to play'
  const download = zh ? '无需下载' : 'No download required'
  return (
    <div className={s.entry}>
      <div className={s.qr}>
        <img src="/h5.png" alt={zh ? 'DarwinDex 玩家端二维码' : 'QR code for the DarwinDex app'} />
        <div>
          <b>{zh ? '扫码开始探索' : 'Scan to start exploring'}</b>
          <span>{free}</span>
          <span>{download}</span>
        </div>
      </div>
      <div className={s.direct}>
        <a className={action.primary} href="https://app.darwindex.app/">
          {zh ? '开始探索' : 'Start Exploring'}
        </a>
        <span>
          {free} · {download}
        </span>
      </div>
    </div>
  )
}

export default function Home() {
  const [zh, setZh] = useState(false)
  const [direct, setDirect] = useState<boolean>()
  useEffect(() => {
    // A tablet in landscape and a desktop window may have exactly the same dimensions.
    const mobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent)
    const ipad = navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)
    setDirect(mobile || ipad || matchMedia('(pointer: coarse) and (hover: none)').matches)
    function readLanguage() {
      const chinese = prefersChinese()
      document.documentElement.lang = chinese ? 'zh-CN' : 'en'
      setZh(chinese)
    }
    readLanguage()
    window.addEventListener('pageshow', readLanguage)
    return () => window.removeEventListener('pageshow', readLanguage)
  }, [])
  function choose(chinese: boolean) {
    document.documentElement.lang = chinese ? 'zh-CN' : 'en'
    setZh(chinese)
    saveLanguage(chinese ? 'zh' : 'en')
  }
  return (
    <div className={s.site} data-direct={direct}>
      <Navigation zh={zh} choose={choose} />
      <main>
        <section className={s.hero} id="how" tabIndex={-1}>
          <div className={s.world}>
            <img className={s.rabbit} alt="" src="/rabbit.svg" />
            <img className={s.duck} alt="" src="/duck.svg" />
            <i />
            <i />
            <i />
            <i />
            <div className={s.copy}>
              <img src="/brand.svg" alt="DarwinDex" />
              <h1>
                {zh ? '真实的动物，' : 'Real animals.'}
                <br />
                {zh ? '独一无二的收藏卡。' : 'One-of-a-kind cards.'}
              </h1>
              <p>
                {zh
                  ? '将你遇见的动物变成像素收藏卡'
                  : 'Turn the animals you meet into collectible pixel cards.'}
                <span className={s.long}>
                  {zh
                    ? '，发现新的物种，记录它们独特的模样，建立专属于你的图鉴。'
                    : " Discover new species, capture their unique features, and build a Dex that's yours alone."}
                </span>
              </p>
              <Entry zh={zh} />
            </div>
            <Demo zh={zh} />
            <a className={s.down} href="#collection" aria-label={zh ? '向下浏览' : 'Scroll down'} />
          </div>
        </section>
        <Collection zh={zh} />
        <Faq zh={zh}>
          <aside className={s.again} id="explore" tabIndex={-1}>
            <div className={s.scene} />
            <div>
              <h2>{zh ? '准备好探索了吗？' : 'Ready to explore?'}</h2>
              <Entry zh={zh} />
            </div>
          </aside>
        </Faq>
      </main>
    </div>
  )
}
