import { type MouseEvent, type PointerEvent, useEffect, useState, useRef } from 'react'
import type { tiers } from './cards.data'
import sprite from '../../_art/lin-guide.webp'
import s from './guide.module.css'

type Card = (typeof tiers)[number]

// A swipe on the card can suppress the browser's next synthesized click.
// Activate a stationary touch on release, keeping native keyboard and mouse clicks.
function useTap(action: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const handled = useRef(false)
  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary) return
      handled.current = false
      start.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null
    },
    onPointerCancel() {
      start.current = null
    },
    onPointerUp(e: PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || !start.current) return
      const { x, y } = start.current
      start.current = null
      if (Math.hypot(e.clientX - x, e.clientY - y) < 12) {
        handled.current = true
        action()
      }
    },
    onClick(e: MouseEvent<HTMLButtonElement>) {
      if (!e.detail || !handled.current) action()
    },
  }
}

export function Portrait({ talking, inline = false }: { talking?: boolean; inline?: boolean }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    const image = new Image()
    image.src = typeof sprite === 'string' ? sprite : sprite.src
    void image
      .decode()
      .then(() => {
        if (active) setReady(true)
      })
      .catch(() => {
        /* Keep the embedded portrait. */
      })
    return () => {
      active = false
    }
  }, [])
  return (
    <span
      className={inline ? s.speaker : s.portrait}
      aria-hidden="true"
      data-talking={talking}
      data-sprite={ready}
    />
  )
}

export function Speech({ line, zh, inline = false }: { line: string; zh: boolean; inline?: boolean }) {
  const [count, setCount] = useState(0)
  const parts = line.split('*')
  const text = parts.join('')
  const done = count >= text.length
  useEffect(() => {
    if (done) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number
    let index = 0
    function step() {
      const ch = text[index++]!
      setCount(index)
      if (index < text.length) {
        const pause = /[。！？.!?]/.test(ch) ? 210 : /[，,]/.test(ch) ? 105 : zh ? 45 : 20
        timer = window.setTimeout(step, pause)
      }
    }
    const finish = () => setCount(text.length)
    if (motion.matches) finish()
    else timer = window.setTimeout(step, 180)
    motion.addEventListener('change', finish)
    return () => {
      clearTimeout(timer)
      motion.removeEventListener('change', finish)
    }
  }, [done, text, zh])

  const showAll = useTap(() => setCount(text.length))
  const talking = !done && count > 0 && !/[。！？.!?，,]/.test(text[count - 1]!)
  let offset = 0
  return (
    <>
      {!inline && <Portrait talking={talking} />}
      <button
        type="button"
        className={s.speech}
        data-talking={talking}
        {...showAll}
        aria-label={text}
        aria-disabled={done}
        data-done={done}
      >
        <span aria-hidden="true">
          {parts.map((part, i) => {
            const visible = Math.max(0, count - offset)
            offset += part.length
            return (
              <span key={i}>
                {part.slice(0, visible)}
                <span className={s.rest}>{part.slice(visible)}</span>
              </span>
            )
          })}
        </span>
        {!done && (
          <svg
            className={s.skip}
            viewBox="0 0 16 12"
            width="16"
            height="12"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M0 0h2v2h2v2h2v4H4v2H2v2H0zm8 0h2v2h2v2h2v4h-2v2h-2v2H8z" />
          </svg>
        )}
      </button>
    </>
  )
}

export function Guide({ card, zh }: { card: Card; zh: boolean }) {
  const [index, setIndex] = useState(0)
  const lang = zh ? 1 : 0
  const mystery = card.tier === 'legendary'
  const another = useTap(() => setIndex((i) => (i + 1) % card.notes.length))
  const line = card.notes[index]![lang]
  return (
    <div className={s.guide}>
      <div className={s.title}>
        <h2 id="sample-name">{card.name[lang]}</h2>
        <i>{'latin' in card ? card.latin : card.title[lang]}</i>
      </div>
      <section className={s.bubble}>
        <strong>{zh ? '林博士' : 'Dr. Lin'}</strong>
        <Speech key={line} line={line} zh={zh} />
        <div className={s.actions}>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {card.notes.length}
            <span className={s.hidden}> {line.replaceAll('*', '')}</span>
          </span>
          <button type="button" {...another}>
            {mystery ? (zh ? '下一条线索' : 'Another clue') : zh ? '再讲一个' : 'Tell me more'}
            <svg aria-hidden="true" viewBox="0 0 10 12" width="10" height="12" fill="currentColor">
              <path d="M0 0h2v2h3v2h3v4H5v2H2v2H0Z" />
            </svg>
          </button>
        </div>
      </section>
    </div>
  )
}
