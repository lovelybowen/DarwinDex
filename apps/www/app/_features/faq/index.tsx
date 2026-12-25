import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Footer } from '../../_ui/footer'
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
    <div className={s.end}>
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
      <Footer zh={zh} open={open} />
    </div>
  )
}
