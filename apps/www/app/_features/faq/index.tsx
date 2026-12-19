import { useEffect, useRef, useState, type ReactNode } from 'react'
import { pages } from '../../_lib/documents'
import { Contact } from '../../_ui/contact'
import { questions } from './questions.data'
import s from './faq.module.css'

export function Faq({ zh, children }: { zh: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<number | null>(0)
  const root = useRef<HTMLElement>(null)
  const lang = zh ? 1 : 0

  useEffect(() => {
    function restore() {
      const saved = history.state?.faq
      if (!saved && location.hash !== '#footer') return
      if (saved) setOpen(saved.open)
      void document.fonts.ready.then(() =>
        requestAnimationFrame(() => {
          const link = document.getElementById(saved?.link ?? 'footer')
          if (!link) return
          if (saved) window.scrollTo(0, saved.y)
          link.focus({ preventScroll: true })
          link.scrollIntoView({ block: 'nearest' })
        }),
      )
    }
    restore()
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  function toggle(i: number) {
    setOpen(open === i ? null : i)
    if (open !== i)
      requestAnimationFrame(() => {
        const button = root.current?.querySelector('button[aria-expanded=true]')
        if (!button) return
        const rect = button.getBoundingClientRect()
        const bar = document.querySelector('header')!.getBoundingClientRect().bottom
        if (rect.top < bar || rect.bottom + 48 > innerHeight) window.scrollBy(0, rect.top - bar - 10)
      })
  }
  return (
    <>
      <section ref={root} id="faq" tabIndex={-1} className={s.faq}>
        <div>
          <small>FAQ</small>
          <h2>{zh ? '探索前，先了解一下' : 'Before you explore'}</h2>
          {questions.map(({ question, answer }, i) => (
            <div className={s.question} key={i}>
              <button aria-controls={'answer-' + i} aria-expanded={i === open} onClick={() => toggle(i)}>
                {question[lang]}
              </button>
              <p id={'answer-' + i} hidden={i !== open}>
                {answer[lang]}
              </p>
            </div>
          ))}
        </div>
        {children}
      </section>
      <footer id="footer" tabIndex={-1} className={s.footer}>
        <nav>
          {pages.map(({ path, title }) => (
            <a
              key={path}
              id={path}
              href={'/' + path}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                e.preventDefault()
                history.replaceState({ ...history.state, faq: { open, y: scrollY, link: path } }, '')
                location.assign(e.currentTarget.href + '#home')
              }}
            >
              {title[lang]}
            </a>
          ))}
        </nav>
        <div>
          <Contact zh={zh} />
          <a href="#how">
            {zh ? '返回顶部' : 'Back to top'} <span aria-hidden="true">↑</span>
          </a>
        </div>
        <div>
          © 2026 DarwinDex. <span>{zh ? '保留所有权利。' : 'All rights reserved.'}</span>
        </div>
      </footer>
    </>
  )
}
