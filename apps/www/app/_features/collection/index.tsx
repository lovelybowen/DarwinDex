import { Down } from '../../_ui/down'
import { Scenery } from '../../_ui/scenery'
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { discoveryCredit, tiers } from './cards.data'
import { Artwork } from '../../_ui/artwork'
import { useNearby } from '../../_ui/use-nearby'
import { Guide } from './guide'
import s from './collection.module.css'
import d from './details.module.css'

import commonZH from '../../_art/cards/common-zh.webp'
import commonEN from '../../_art/cards/common-en.webp'
import uncommonZH from '../../_art/cards/uncommon-zh.webp'
import uncommonEN from '../../_art/cards/uncommon-en.webp'
import rareZH from '../../_art/cards/rare-zh.webp'
import rareEN from '../../_art/cards/rare-en.webp'
import epicZH from '../../_art/cards/epic-zh.webp'
import epicEN from '../../_art/cards/epic-en.webp'
import legendaryZH from '../../_art/cards/legendary-zh.webp'
import legendaryEN from '../../_art/cards/legendary-en.webp'

export { Portrait, Speech } from './guide'
export const sampleAnimals = { mallard: tiers[0], rabbit: tiers[1], kingfisher: tiers[2], fox: tiers[3] }

const thumbnails = {
  common: [commonEN, commonZH],
  uncommon: [uncommonEN, uncommonZH],
  rare: [rareEN, rareZH],
  epic: [epicEN, epicZH],
  legendary: [legendaryEN, legendaryZH],
} as const

type Selection = {
  index: number
  trigger: HTMLButtonElement
  previews: (string | undefined)[]
  restore: () => void
}

function position(index: number, length: number) {
  return `0${index + 1} / 0${length}`
}

function Arrow({
  label,
  previous,
  onClick,
}: {
  label: string
  previous?: boolean
  onClick: () => void
}) {
  return (
    <button className={s.arrow} aria-label={label} onClick={onClick}>
      <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
        <path
          transform={previous ? undefined : 'translate(16 12) rotate(180)'}
          d="M4 1h2v2H4zm-2 2h2v2H2zM0 5h16v2H0zm2 2h2v2H2zm2 2h2v2H4z"
        />
      </svg>
    </button>
  )
}

function ZoomIcon({ out = false }: { out?: boolean }) {
  return (
    <svg className={s.zoom} aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      <path fillRule="evenodd" d="M6 2h8v2h2v2h2v8h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2zM6 6v8h8V6z" />
      <path d="M15 15h3v2h2v2h2v3h-3v-2h-2v-2h-2zM7 9h6v2H7z" />
      {!out && <path d="M9 7h2v6H9z" />}
    </svg>
  )
}

function Details({
  zh,
  selection,
  setSelection,
  faces,
}: {
  zh: boolean
  selection: Selection
  faces: string[]
  setSelection: (next?: Selection) => void
}) {
  const { index, restore } = selection
  const lang = zh ? 1 : 0
  const card = tiers[index]!
  const credit = card.tier === 'legendary' ? undefined : discoveryCredit(card, zh)
  const dialog = useRef<HTMLDialogElement>(null)
  const [solo, setSolo] = useState(false)
  const closing = useRef(false)
  const trigger = selection.trigger
  function travel(back = false) {
    const face = dialog.current?.querySelector<HTMLElement>('[data-face]')
    if (!face || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const from = trigger.getBoundingClientRect()
    const to = face.getBoundingClientRect()
    const delta = `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width})`
    return face.animate([{ transform: delta }, { transform: 'none' }], {
      duration: back ? 180 : 280,
      direction: back ? 'reverse' : 'normal',
      easing: 'cubic-bezier(.2,.72,.3,1)',
      fill: back ? 'forwards' : 'none',
    })
  }
  // A synthesized click from the opening tap can land on the newly mounted dialog.
  const receivedPress = useRef(false)
  const suppressTap = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    dialog.current!.showModal()
    travel()
  }, [])

  function turn(step: number) {
    if (closing.current) return
    setSelection({ ...selection, index: (index + step + tiers.length) % tiers.length })
  }

  function close() {
    if (closing.current) return
    closing.current = true
    const flight = !solo && trigger.dataset.tier === card.tier ? travel(true) : undefined
    if (flight) flight.onfinish = () => dialog.current?.close()
    else dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      className={d.dialog}
      data-solo={solo}
      onPointerDownCapture={() => {
        receivedPress.current = true
      }}
      onClickCapture={(e) => {
        if (e.detail && !receivedPress.current) e.stopPropagation()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (solo) setSolo(false)
        else close()
      }}
      aria-label={card.name[lang]}
      onClose={() => {
        setSelection()
        restore()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          turn(e.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <header>
        <span className={d.mobileTitle}>{card.name[lang]}</span>
        <button className={s.arrow} aria-label={zh ? '关闭' : 'Close'} onClick={close}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            <path d="M1 1h2v2H1zm2 2h2v2H3zm2 2h4v4H5zm4-2h2v2H9zm2-2h2v2h-2zM3 9h2v2H3zm-2 2h2v2H1zm8-2h2v2H9zm2 2h2v2h-2z" />
          </svg>
        </button>
      </header>
      <div className={d.content} key={card.image}>
        <button
          className={d.card}
          data-face=""
          aria-pressed={solo}
          aria-label={solo ? (zh ? '返回讲解' : 'Show guide') : zh ? '单独欣赏卡片' : 'View card only'}
          onClick={(e) => {
            if (!e.detail || !suppressTap.current) setSolo(!solo)
          }}
        >
          <Artwork
            preview={selection.previews[index]}
            failureLabel={zh ? '卡面暂不可用' : 'Card unavailable'}
            thumbnail={thumbnails[card.tier][lang].src}
            src={faces[index]!}
            aria-description={
              credit && 'fact' in card
                ? [card.fact[lang], credit.by, credit.nickname, credit.date].join(' ')
                : undefined
            }
            draggable={false}
            width={840}
            height={1120}
            alt={`${card.name[lang]} · ${'trait' in card ? card.title[lang] + ' · ' + card.trait[lang] : zh ? '五颗星' : 'Five stars'}`}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              suppressTap.current = false
              start.current = { x: e.clientX, y: e.clientY }
            }}
            onPointerCancel={() => {
              start.current = null
            }}
            onPointerUp={(e) => {
              if (!start.current || !e.isPrimary) return
              const dx = e.clientX - start.current.x
              const dy = e.clientY - start.current.y
              start.current = null
              const tap = Math.hypot(dx, dy) <= 12
              suppressTap.current = !tap || e.pointerType === 'touch'
              if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.6)) turn(dx < 0 ? 1 : -1)
              else if (tap && e.pointerType === 'touch') setSolo(!solo)
            }}
          />
          <ZoomIcon out={solo} />
        </button>
        <div className={d.caption}>
          <Guide card={card} zh={zh} />
        </div>
      </div>
      <footer>
        <Arrow previous label={zh ? '上一张' : 'Previous card'} onClick={() => turn(-1)} />
        <output aria-atomic="true">
          {position(index, tiers.length)}
          <span className={d.announcement}>{card.name[lang]}</span>
        </output>
        <Arrow label={zh ? '下一张' : 'Next card'} onClick={() => turn(1)} />
        <button className={d.back} onClick={close}>
          {zh ? '返回精选收藏' : 'Back to collection'}
        </button>
      </footer>
    </dialog>
  )
}

const tones = ['muted', 'frame-uncommon', 'frame-rare', 'frame-epic', 'frame-legendary']

export function Collection({ zh }: { zh: boolean }) {
  const [selection, setSelection] = useState<Selection>()
  const [current, setCurrent] = useState(2)
  const { ref, ready } = useNearby<HTMLElement>()
  // These localized WebP exports already contain the complete H5 poster.
  const faces = tiers.map((card) => `/samples/collection/${card.tier}-${zh ? 'zh' : 'en'}.webp`)
  const lang = zh ? 1 : 0
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)
  function resetDrag(el: HTMLElement) {
    swipe.current = null
    delete el.dataset.dragging
    el.style.removeProperty('--drag')
  }
  const selected = tiers[current]!
  function slide(step: number) {
    setCurrent((i) => (i + step + tiers.length) % tiers.length)
  }
  function open(trigger: HTMLButtonElement) {
    const { innerWidth, innerHeight, scrollY } = window
    setSelection({
      index: current,
      trigger,
      // Carry the visible card into the dialog while its full-size image downloads.
      previews: tiers.map(({ tier }) => {
        const image = ref.current?.querySelector<HTMLImageElement>(`[data-tier="${tier}"] img`)
        return image?.naturalWidth ? image.currentSrc : thumbnails[tier][lang].blurDataURL
      }),
      restore() {
        trigger.focus({ preventScroll: true })
        if (innerWidth === window.innerWidth && innerHeight === window.innerHeight) {
          window.scrollTo({ top: scrollY, behavior: 'instant' })
        } else {
          trigger.scrollIntoView({ block: 'center', behavior: 'instant' })
        }
      },
    })
  }
  return (
    <section
      className={s.collection}
      id="collection"
      ref={ref}
      data-ready={ready}
      tabIndex={-1}
      aria-labelledby="collection-title"
      style={{ '--tone': 'var(--' + tones[current] + ')' } as CSSProperties}
      onKeyDown={(e) => {
        if (selection || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        const step = e.key === 'ArrowLeft' ? -1 : 1
        if (e.target instanceof HTMLButtonElement && e.target.hasAttribute('data-offset')) {
          e.currentTarget
            .querySelector<HTMLButtonElement>(`[data-offset="${step}"]`)
            ?.focus({ preventScroll: true })
        }
        slide(step)
      }}
    >
      {ready && <Scenery name="moonlit" />}
      <div className={s.motes} aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 97) + '%',
              top: ((i * 53) % 87) + 6 + '%',
              animationDelay: -i * 1.3 + 's',
            }}
          />
        ))}
      </div>
      <div className={s.intro}>
        <h2 id="collection-title">{zh ? '精选收藏' : 'Collection'}</h2>
        <p>{zh ? '每一次相遇，都值得珍藏。' : 'Every encounter is worth keeping.'}</p>
      </div>
      <div
        className={s.stage}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          suppressClick.current = false
          swipe.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          if (!swipe.current || !e.isPrimary) return
          const dx = e.clientX - swipe.current.x
          if (Math.abs(dx) < 5 && !e.currentTarget.dataset.dragging) return
          if (Math.abs(dx) < Math.abs(e.clientY - swipe.current.y)) return
          const el = e.currentTarget
          el.dataset.dragging = 'true'
          el.style.setProperty('--drag', dx + 'px')
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') resetDrag(e.currentTarget)
        }}
        onPointerCancel={(e) => resetDrag(e.currentTarget)}
        onPointerUp={(e) => {
          if (!swipe.current || !e.isPrimary) return
          const dx = e.clientX - swipe.current.x
          const dy = e.clientY - swipe.current.y
          resetDrag(e.currentTarget)
          if (Math.abs(dx) > Math.max(36, Math.abs(dy) * 1.4)) {
            suppressClick.current = true
            slide(dx < 0 ? 1 : -1)
          } else if (
            e.pointerType === 'touch' &&
            Math.hypot(dx, dy) < 12 &&
            e.target instanceof Element
          ) {
            // Browsers may suppress the first click after a swipe. Handle the tap once.
            suppressClick.current = true
            e.target.closest('button')?.click()
          }
        }}
      >
        {tiers.map((card, i) => {
          const offset = ((i - current + tiers.length + 2) % tiers.length) - 2
          const center = offset === 0
          return (
            <button
              key={card.image}
              className={s.slot}
              data-offset={offset}
              data-tier={card.tier}
              style={{ '--rim': 'var(--' + tones[i] + ')' } as CSSProperties}
              tabIndex={center ? 0 : -1}
              aria-current={center}
              aria-label={
                zh
                  ? (center ? '放大' : '选中') + card.title[lang] + '卡片 · ' + card.name[lang]
                  : (center ? 'View ' : 'Select ') + card.title[lang] + ' card · ' + card.name[lang]
              }
              onPointerMove={(e) => {
                if (!center || e.pointerType !== 'mouse') return
                const el = e.currentTarget
                const rect = el.getBoundingClientRect()
                const x = (e.clientX - rect.left) / rect.width
                const y = (e.clientY - rect.top) / rect.height
                el.style.setProperty('--rx', (0.5 - y) * 9 + 'deg')
                el.style.setProperty('--ry', (x - 0.5) * 12 + 'deg')
                el.style.setProperty('--beam', x * 100 + '%')
              }}
              onClick={(e) => {
                if (e.detail && suppressClick.current) return
                if (!center) setCurrent(i)
                else open(e.currentTarget)
              }}
            >
              <span className={s.face}>
                {ready && (
                  <Artwork
                    key={faces[i]}
                    failureLabel={card.name[lang]}
                    preview={thumbnails[card.tier][lang].blurDataURL}
                    thumbnail={thumbnails[card.tier][lang].src}
                    draggable={false}
                    alt=""
                    src={faces[i]!}
                    srcSet={`${thumbnails[card.tier][lang].src} 420w, ${faces[i]} 840w`}
                    sizes="(max-width: 900px) and (orientation: portrait) min(68vw, 440px), (max-width: 580px) min(68vw, 440px), min(26vw, 490px)"
                    fetchPriority={center ? 'high' : 'low'}
                    width={840}
                    height={1120}
                  />
                )}
                {center && (
                  <span aria-hidden="true" className={s.finish}>
                    {Array.from({ length: [0, 0, 2, 5, 8][i]! }, (_, n) => (
                      <i key={n} />
                    ))}
                  </span>
                )}
              </span>
              {center && <ZoomIcon />}
              <span className={s.label}>{card.title[lang]}</span>
            </button>
          )
        })}
      </div>
      <div className={s.controls}>
        <Arrow previous label={zh ? '上一张' : 'Previous card'} onClick={() => slide(-1)} />
        <div className={s.dots}>
          {tiers.map((card, i) => (
            <button
              key={card.image}
              aria-label={(zh ? '切换到' : 'Go to ') + card.title[lang]}
              aria-pressed={card === selected}
              onClick={() => setCurrent(i)}
            >
              <i data-active={card === selected} />
            </button>
          ))}
        </div>
        <span className={d.announcement} aria-live="polite">
          {selected.title[lang]} · {selected.name[lang]}
        </span>
        <Arrow label={zh ? '下一张' : 'Next card'} onClick={() => slide(1)} />
      </div>
      <p className={s.note}>
        {zh
          ? '稀有度仅表示游戏收集难度，与保护等级无关。'
          : 'Rarity measures in-game collecting difficulty only.'}
      </p>
      {selection && <Details zh={zh} selection={selection} setSelection={setSelection} faces={faces} />}
      <Down to="parents" label={zh ? '前往给家长的一封信' : 'Go to A Letter to Parents'} />
    </section>
  )
}
