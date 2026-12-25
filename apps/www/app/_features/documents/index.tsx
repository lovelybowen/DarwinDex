'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@darwindex/ui/icon'
import { Navigation } from '../../_ui/navigation'
import { Footer } from '../../_ui/footer'
import site from '../../_ui/navigation.module.css'
import { useLanguage } from '../../_ui/language'
import { pages, type Page } from '../../_lib/documents'
import { Contact } from '../../_ui/contact'
import { documents } from './copy.data'
import { Credits, type License } from './credits'
import s from './reader.module.css'

const symbols = { privacy: 'shield', terms: 'book', credits: 'pencil' } as const

function number(i: number) {
  return String(i).padStart(2, '0')
}

export function Reader({ page, licenses }: { page: Page; licenses?: License[] }) {
  const { zh, choose } = useLanguage()
  const [source, setSource] = useState<'settings' | 'about'>()
  const [current, setCurrent] = useState(0)
  const sheet = useRef<HTMLDialogElement>(null)
  const bar = useRef<HTMLButtonElement>(null)
  const article = useRef<HTMLElement>(null)
  const progress = useRef<HTMLDivElement>(null)
  const readingPosition = useRef<{ anchor: Element; gap: number } | null>(null)
  const lang = zh ? 1 : 0
  const { sections } = documents[page]
  const title = pages.find((p) => p.path === page)!.title[lang]
  function offset() {
    return bar.current!.offsetHeight
      ? bar.current!.getBoundingClientRect().height +
          (parseFloat(getComputedStyle(bar.current!).top) || 0)
      : document.querySelector('header')!.offsetHeight
  }
  function headings() {
    return Array.from(article.current!.querySelectorAll('h2'))
  }
  useEffect(() => {
    if (history.length !== 1) return
    if (location.hash === '#settings') setSource('settings')
    if (location.hash === '#about') setSource('about')
  }, [])
  useEffect(() => {
    document.title = title + ' | DarwinDex'
    function update() {
      const top = offset() + 28
      const body = article.current!.getBoundingClientRect()
      const length = Math.max(1, body.height + top - innerHeight)
      const fraction = Math.min(1, Math.max(0, (top - body.top) / length))
      progress.current!.style.transform = 'scaleX(' + fraction + ')'
      let active = 0
      const titles = headings()
      titles.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= top) active = i
      })
      if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight) {
        const selected = titles.findIndex(
          (el) => el === document.activeElement && el.getBoundingClientRect().top >= top - 28,
        )
        active = selected >= 0 ? selected : titles.length - 1
      }
      setCurrent(active)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(article.current!)
    window.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [zh, title])
  useEffect(() => {
    const position = readingPosition.current
    if (!position) return
    readingPosition.current = null
    const { anchor, gap } = position
    function restore() {
      window.scrollBy(0, anchor.getBoundingClientRect().top - offset() - gap)
    }
    restore()
    // The new language can load a different pixel font after the first layout.
    const restoredY = window.scrollY
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (!cancelled && Math.abs(window.scrollY - restoredY) < 2) restore()
    })
    return () => {
      cancelled = true
    }
  }, [zh])

  function translate(chinese: boolean) {
    if (chinese === zh) return
    const top = offset()
    const anchor = Array.from(article.current!.querySelectorAll('h2,p,summary,pre')).find(
      (el) => el.getBoundingClientRect().bottom > top,
    )
    if (anchor && scrollY > top) {
      readingPosition.current = { anchor, gap: anchor.getBoundingClientRect().top - top }
    }
    choose(chinese)
  }
  const returnLabel =
    source === 'about'
      ? zh
        ? '返回关于'
        : 'Back to About'
      : source === 'settings'
        ? zh
          ? '返回设置'
          : 'Back to Settings'
        : undefined
  const contents = zh ? '章节目录' : 'On this page'
  const links = sections.map(({ title }, i) => (
    <button
      key={i}
      aria-current={current === i ? 'location' : undefined}
      onClick={() => {
        sheet.current!.close()
        const heading = headings()[i]!
        heading.focus({ preventScroll: true })
        setCurrent(i)
        window.scrollBy({
          top: heading.getBoundingClientRect().top - offset() - 18,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      }}
    >
      <span>{number(i + 1)}</span>
      {title[lang]}
    </button>
  ))
  return (
    <div className={site.site} lang={zh ? 'zh-CN' : 'en'}>
      <Navigation zh={zh} choose={translate} returnLabel={returnLabel} />
      <div className={s.reader}>
        <div className={s.track} aria-hidden="true">
          <div ref={progress} />
        </div>
        <div className={s.title}>
          <h1 tabIndex={-1}>
            <Icon name={symbols[page]} />
            {title}
          </h1>
        </div>
        <button
          ref={bar}
          className={s.bar}
          aria-haspopup="dialog"
          onClick={() => {
            sheet.current!.showModal()
            sheet.current!.querySelector<HTMLButtonElement>('[aria-current]')!.focus()
          }}
        >
          <span>
            {number(current + 1)} / {number(sections.length)}
          </span>
          <strong>
            {sections.map(({ title }, i) => (
              <span aria-hidden={current !== i} key={i}>
                {title[lang]}
              </span>
            ))}
          </strong>
          <svg width="20" height="16" fill="currentColor" aria-hidden>
            <path d="M0 0h3v3H0zm5 0h15v3H5zM0 6h3v3H0zm5 0h15v3H5zM0 12h3v3H0zm5 0h15v3H5z" />
          </svg>
        </button>
        <dialog
          ref={sheet}
          aria-label={contents}
          onClick={(e) => {
            if (e.target === e.currentTarget) sheet.current!.close()
          }}
        >
          <div>
            <b>{contents}</b>
            <button aria-label={zh ? '关闭' : 'Close'} onClick={() => sheet.current!.close()}>
              <svg width="14" height="14" aria-hidden fill="currentColor">
                <path d="M0 0h2v2H0zm2 2h2v2H2zm2 2h2v2H4zm2 2h2v2H6zm2 2h2v2H8zm2 2h2v2h-2zm2 2h2v2h-2zM12 0h2v2h-2zm-2 2h2v2h-2zM8 4h2v2H8zM4 8h2v2H4zm-2 2h2v2H2zm-2 2h2v2H0z" />
              </svg>
            </button>
          </div>
          <nav aria-label={contents} className={s.list}>
            {links}
          </nav>
        </dialog>
        <main className={s.grid}>
          <aside aria-label={contents}>
            <small>{contents}</small>
            <nav aria-label={contents} className={s.list}>
              {links}
            </nav>
          </aside>
          <article ref={article}>
            {sections.map(({ title, paragraphs }, i) => (
              <section key={i}>
                <h2 tabIndex={-1}>
                  <span aria-hidden="true">{number(i + 1)}</span>
                  {title[lang]}
                </h2>
                {paragraphs.map((p, j) => (
                  <p key={j}>{p[lang]}</p>
                ))}
                {licenses && <Credits part={i} zh={zh} licenses={licenses} />}
                {i === sections.length - 1 && (
                  <div className={s.contact}>
                    <Contact zh={zh} />
                  </div>
                )}
              </section>
            ))}
          </article>
        </main>
      </div>
      <Footer zh={zh} current={page} />
    </div>
  )
}
