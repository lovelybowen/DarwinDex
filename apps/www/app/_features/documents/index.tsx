'use client'

import { useEffect, useRef, useState } from 'react'
import { prefersChinese, saveLanguage } from '@darwindex/design/language'
import { pages, type Page } from '../../_lib/documents'
import { Contact } from '../../_ui/contact'
import { documents } from './copy.data'
import { Credits, type License } from './credits'
import s from './reader.module.css'

type Source = 'settings' | 'about' | 'home' | 'direct'

function readSource(): Source {
  if (history.length === 1) {
    if (location.hash === '#settings') return 'settings'
    if (location.hash === '#about') return 'about'
  }
  if (
    location.hash === '#home' &&
    history.length > 1 &&
    (history.state?.fromFooter || document.referrer.startsWith(location.origin + '/'))
  ) {
    history.replaceState({ ...history.state, fromFooter: true }, '')
    return 'home'
  }
  return 'direct'
}

function number(i: number) {
  return String(i).padStart(2, '0')
}

export function Reader({ page, licenses }: { page: Page; licenses?: License[] }) {
  const [zh, setZh] = useState(false)
  const [source, setSource] = useState<Source>('direct')
  const [current, setCurrent] = useState(0)
  const sheet = useRef<HTMLDialogElement>(null)
  const bar = useRef<HTMLButtonElement>(null)
  const article = useRef<HTMLElement>(null)
  const header = useRef<HTMLElement>(null)
  const lang = zh ? 1 : 0
  const { sections, intro } = documents[page]
  const title = pages.find((p) => p.path === page)!.title[lang]
  function offset() {
    return bar.current!.offsetHeight
      ? bar.current!.getBoundingClientRect().height +
          (parseFloat(getComputedStyle(bar.current!).top) || 0)
      : header.current!.offsetHeight
  }
  function headings() {
    return Array.from(article.current!.querySelectorAll('h2'))
  }
  useEffect(() => {
    setSource(readSource())
    const sync = () => setZh(prefersChinese())
    sync()
    window.addEventListener('pageshow', sync)
    return () => window.removeEventListener('pageshow', sync)
  }, [])
  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-CN' : 'en'
    document.title = title + ' | DarwinDex'
    function update() {
      const top = offset() + 28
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
  function translate() {
    const top = offset()
    const anchor = Array.from(article.current!.querySelectorAll('h2,p,summary,pre')).find(
      (el) => el.getBoundingClientRect().bottom > top,
    )
    const y = anchor?.getBoundingClientRect().top
    saveLanguage(zh ? 'en' : 'zh')
    setZh(!zh)
    if (anchor && y !== undefined && scrollY > top)
      requestAnimationFrame(() => {
        window.scrollBy(0, anchor.getBoundingClientRect().top - y + top - offset())
      })
  }
  function back() {
    if (source === 'home') history.back()
    else if (source === 'direct') location.replace('/#footer')
    else window.close()
  }
  const label =
    source === 'about'
      ? zh
        ? '返回关于'
        : 'Back to About'
      : source === 'settings'
        ? zh
          ? '返回设置'
          : 'Back to Settings'
        : zh
          ? '返回首页'
          : 'Back to home'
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
        window.scrollBy(0, heading.getBoundingClientRect().top - offset() - 18)
      }}
    >
      <span>{number(i + 1)}</span>
      {title[lang]}
    </button>
  ))
  return (
    <div className={s.reader} lang={zh ? 'zh-CN' : 'en'}>
      <header ref={header}>
        <div className={s.top}>
          <button className={s.back} onClick={back}>
            ← <span>{label}</span>
            <span>{zh ? '返回' : 'Back'}</span>
          </button>
          <img src="/brand.svg" alt="DarwinDex" />
          <button className={s.language} onClick={translate}>
            {zh ? 'EN' : '简中'}
          </button>
        </div>
      </header>
      <nav className={s.tabs}>
        {pages.map((p) => (
          <a
            key={p.path}
            href={'/' + p.path}
            aria-current={page === p.path ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              if (p.path === page) window.scrollTo(0, 0)
              else location.replace(e.currentTarget.href + (source === 'direct' ? '' : '#' + source))
            }}
          >
            <span>{p.title[lang]}</span>
            <span>{p.short[lang]}</span>
          </a>
        ))}
      </nav>
      <div className={s.banner}>
        <div>
          <small>{zh ? '评审稿' : 'DRAFT FOR REVIEW'}</small>
          <h1 tabIndex={-1}>{title}</h1>
          <p>{intro[lang]}</p>
        </div>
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
        <nav className={s.list}>{links}</nav>
      </dialog>
      <main className={s.grid}>
        <aside>
          <small>{contents}</small>
          <nav className={s.list}>{links}</nav>
        </aside>
        <article ref={article}>
          {sections.map(({ title, paragraphs }, i) => (
            <section key={i}>
              <h2 tabIndex={-1}>{title[lang]}</h2>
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
          <div className={s.note}>
            <b>{zh ? '评审稿说明' : 'Draft status'}</b>
            {zh
              ? '运营主体、首发地区与准入、服务商的数据处理、保留与清理能力、适用条款和联系方式均待核定。'
              : 'The operator, launch regions, eligibility checks, provider data handling, retention, deletion capabilities, applicable terms and contact details are under review.'}
            {licenses &&
              (zh
                ? '正式来源、版本、素材授权与字体覆盖仍待核对。'
                : ' Final sources, editions, asset permissions and font coverage still need review.')}
          </div>
        </article>
      </main>
      <footer>
        <button onClick={back}>← {label}</button>
        <button
          onClick={() => {
            document.querySelector('h1')!.focus({ preventScroll: true })
            window.scrollTo(0, 0)
          }}
        >
          {zh ? '返回顶部' : 'Back to top'} ↑
        </button>
      </footer>
    </div>
  )
}
