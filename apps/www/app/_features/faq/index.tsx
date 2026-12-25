import { Scenery } from '../../_ui/scenery'
import { useNearby } from '../../_ui/use-nearby'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Footer } from '../../_ui/footer'
import { questions } from './questions.data'
import s from './faq.module.css'

export function Faq({ zh, children }: { zh: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<number | null>(0)
  const list = useRef<HTMLDivElement>(null)
  const backdrop = useNearby<HTMLDivElement>()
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

  useEffect(() => {
    if (open === null) return
    const panel = list.current
    const item = panel?.querySelector('button[aria-expanded=true]')?.parentElement
    if (!panel || !item) return
    const rect = item.getBoundingClientRect()
    const bounds = panel.getBoundingClientRect()
    if (rect.top < bounds.top || rect.height > bounds.height) panel.scrollTop += rect.top - bounds.top
    else if (rect.bottom > bounds.bottom) panel.scrollTop += rect.bottom - bounds.bottom
  }, [open, zh])
  return (
    <div className={s.end} ref={backdrop.ref} data-ready={backdrop.ready}>
      {backdrop.ready && <Scenery name="moonlit" />}
      <section id="faq" tabIndex={-1} className={s.faq}>
        <div className={s.column}>
          <div className={s.heading}>
            <small>FAQ</small>
            <h2>{zh ? '探索前，先了解一下' : 'Before you explore'}</h2>
          </div>
          <div ref={list} className={s.list} data-faq-list="">
            {questions.map(({ question, answer }, i) => (
              <div className={s.question} key={i}>
                <button
                  aria-controls={'answer-' + i}
                  aria-expanded={i === open}
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  {question[lang]}
                </button>
                <p id={'answer-' + i} hidden={i !== open}>
                  {answer[lang]}
                </p>
              </div>
            ))}
          </div>
        </div>
        {children}
      </section>
      <Footer zh={zh} open={open} />
    </div>
  )
}
