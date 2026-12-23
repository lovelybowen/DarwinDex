import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import s from './guide.module.css'

export type GuideData = {
  id: string
  closed: boolean
  identification: NonNullable<components['schemas']['Identification']>
}

export function Guide({
  english,
  guide,
  introduction = true,
  toggle,
}: {
  english: boolean
  guide: GuideData
  introduction?: boolean
  toggle: () => void
}) {
  const { closed } = guide
  const button = useRef<HTMLButtonElement>(null)
  const focus = useRef(false)
  useEffect(() => {
    if (focus.current) button.current?.focus()
  }, [closed])
  function switchGuide() {
    focus.current = true
    toggle()
  }
  if (closed)
    return (
      <section className={s.closed}>
        <h1>{english ? 'Still analyzing' : '分析仍在继续'}</h1>
        {english ? 'Your card is taking shape.' : '正在绘制你的个体卡。'}
        <button type="button" ref={button} onClick={switchGuide}>
          {english ? 'ASK DR. LIN' : '请林博士讲解'}
        </button>
      </section>
    )
  return (
    <section
      className={s.guide}
      onKeyDown={(event) => {
        if (event.key === 'Escape') switchGuide()
      }}
    >
      <Speech
        english={english}
        data={introduction ? guide.identification : { guide: guide.identification.guide }}
        close={
          <button type="button" ref={button} onClick={switchGuide}>
            {english ? 'Close' : '关闭'}
          </button>
        }
      />
    </section>
  )
}

export function CardGuide({
  english,
  guide,
  collapse,
}: {
  english: boolean
  guide: GuideData['identification']['guide']
  collapse: () => void
}) {
  const section = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    section.current?.focus({ preventScroll: true })
    section.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <section
      ref={section}
      className={s.guide + ' ' + s.inline}
      aria-label={english ? 'Dr. Lin' : '林博士'}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') collapse()
      }}
    >
      <Speech
        english={english}
        data={{ guide }}
        close={
          <button type="button" onClick={collapse}>
            {english ? 'Collapse' : '收起'}
          </button>
        }
      />
    </section>
  )
}

export function ClueGuide({
  className,
  english,
  guide,
  close,
}: {
  className?: string
  english: boolean
  guide: GuideData['identification']['guide']
  close: () => void
}) {
  return (
    <div className={[className, s.guide].join(' ')}>
      <Speech
        english={english}
        data={{ guide }}
        close={
          <button type="button" onClick={close}>
            {english ? 'Close' : '关闭'}
          </button>
        }
      />
    </div>
  )
}

function Speech({
  english,
  data,
  close,
}: {
  english: boolean
  data: Pick<GuideData['identification'], 'guide'> &
    Partial<Pick<GuideData['identification'], 'commonName' | 'scientificName'>>
  close: React.ReactNode
}) {
  const [initialEnglish] = useState(english)
  const [count, reveal] = useState(0)
  const [expanded, expand] = useState(false)
  const text = english ? data.guide.en : data.guide.zh
  const language = english ? 'en' : 'zh'
  const name = !data.commonName
    ? ''
    : english
      ? 'It’s a ' + data.commonName.en.toLowerCase() + ', '
      : '这是' + data.commonName.zh + '，学名是'
  const end = !data.scientificName ? '' : english ? '! ' : '！'
  useEffect(() => {
    if (expanded) return
    if (english !== initialEnglish) {
      expand(true)
      return
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number
    let index = 0
    function step() {
      index++
      reveal(index)
      if (index < text.length) {
        const ch = text[index - 1]!
        timer = window.setTimeout(
          step,
          /[。！？.!?]/.test(ch) ? 180 : /[,，]/.test(ch) ? 95 : english ? 20 : 45,
        )
      }
    }
    function finish() {
      clearTimeout(timer)
      reveal(text.length)
    }
    if (motion.matches) finish()
    else timer = window.setTimeout(step, 180)
    motion.addEventListener('change', finish)
    return () => {
      clearTimeout(timer)
      motion.removeEventListener('change', finish)
    }
  }, [text, english, initialEnglish, expanded])
  const all = () => {
    expand(true)
  }
  const length = expanded || english !== initialEnglish ? text.length : count
  return (
    <>
      <img src="/lin.webp" alt="" />
      <div className={s.bubble}>
        <b>{english ? 'DR. LIN' : '林博士'}</b>
        <button
          type="button"
          className={s.copy}
          onClick={all}
          lang={language}
          aria-label={name + (data.scientificName ?? '') + end + text}
        >
          {name}
          {data.scientificName && <span>{data.scientificName}</span>}
          {end}
          {text.slice(0, length)}
          <span aria-hidden className={s.rest}>
            {text.slice(length)}
          </span>
        </button>
        <div className={s.actions}>
          <button type="button" onClick={all}>
            {english ? 'Show all' : '显示全文'}
          </button>
          {close}
        </div>
      </div>
    </>
  )
}
