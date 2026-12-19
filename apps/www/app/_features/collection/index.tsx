import { useLayoutEffect, useRef, useState } from 'react'
import { cats, tiers } from './cards.data'
import { Discovery } from './discovery'
import s from './collection.module.css'
import d from './details.module.css'

type Selection = {
  group: typeof cats | typeof tiers
  index: number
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

function Details({
  zh,
  selection,
  setSelection,
}: {
  zh: boolean
  selection: Selection
  setSelection: (next?: Selection) => void
}) {
  const { group, index, restore } = selection
  const lang = zh ? 1 : 0
  const card = group[index]!
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    dialog.current!.showModal()
  }, [])

  function turn(step: number) {
    setSelection({ ...selection, index: (index + step + group.length) % group.length })
  }

  const close = () => dialog.current?.close()

  return (
    <dialog
      ref={dialog}
      className={d.dialog}
      aria-labelledby="sample-name"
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
        <small>{zh ? '官方样例' : 'OFFICIAL EXAMPLE'}</small>
        <button className={s.arrow} aria-label={zh ? '关闭' : 'Close'} onClick={close}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            <path d="M1 1h2v2H1zm2 2h2v2H3zm2 2h4v4H5zm4-2h2v2H9zm2-2h2v2h-2zM3 9h2v2H3zm-2 2h2v2H1zm8-2h2v2H9zm2 2h2v2h-2z" />
          </svg>
        </button>
      </header>
      <div className={d.content} key={card.image}>
        <img
          className={d.card}
          src={card.image}
          draggable={false}
          width={840}
          height={1120}
          alt={`${card.name[lang]} · ${'trait' in card ? card.trait[lang] : zh ? '五颗星' : 'Five stars'}`}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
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
            if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.6)) turn(dx < 0 ? 1 : -1)
          }}
        />
        <div className={d.caption}>
          <h2 id="sample-name">{card.name[lang]}</h2>
          <i>{'latin' in card ? card.latin : card.title[lang]}</i>
          <section>
            <img src="/lin.webp" alt="" />
            <div>
              <b>{zh ? '林博士' : 'Dr. Lin'}</b>
              <p>{card.note[lang]}</p>
            </div>
          </section>
        </div>
      </div>
      <footer>
        <Arrow previous label={zh ? '上一张' : 'Previous card'} onClick={() => turn(-1)} />
        <output aria-atomic="true">
          {position(index, group.length)}
          <span className={d.announcement}>
            {card.name[lang]} · {card.note[lang]}
          </span>
        </output>
        <Arrow label={zh ? '下一张' : 'Next card'} onClick={() => turn(1)} />
        <button className={d.back} onClick={close}>
          {zh ? '返回样例' : 'Back to examples'}
        </button>
      </footer>
    </dialog>
  )
}

export function Collection({ zh }: { zh: boolean }) {
  const [selection, setSelection] = useState<Selection>()
  const [current, setCurrent] = useState(0)
  const rail = useRef<HTMLDivElement>(null)
  const lang = zh ? 1 : 0

  function open(group: Selection['group'], index: number, trigger: HTMLButtonElement) {
    const { innerWidth, innerHeight, scrollY, scrollX } = window
    const left = rail.current!.scrollLeft
    setSelection({
      group,
      index,
      restore() {
        trigger.focus({ preventScroll: true })
        if (innerWidth === window.innerWidth && innerHeight === window.innerHeight) {
          rail.current!.scrollTo({ left, behavior: 'instant' })
          window.scrollTo(scrollX, scrollY)
        } else {
          trigger.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
        }
      },
    })
  }

  function slide(step: number) {
    const row = rail.current!
    const next = (current + step + cats.length) % cats.length
    row.scrollTo({ left: ((row.scrollWidth - row.clientWidth) * next) / (cats.length - 1) })
  }

  return (
    <section className={s.collection} id="collection" tabIndex={-1}>
      <section className={s.album}>
        <small>{zh ? '官方样例' : 'OFFICIAL EXAMPLES'}</small>
        <h2>{zh ? '同一种动物，不同的模样。' : 'One species, many faces.'}</h2>
        <p>
          {zh
            ? '三只猫，三张像素卡。点开看看它们各自的特征。'
            : 'Three cats. Three pixel cards. Open a card to spot the difference.'}
        </p>
        <div
          ref={rail}
          className={s.row}
          onScroll={(e) => {
            const row = e.currentTarget
            const distance = row.scrollWidth - row.clientWidth
            if (distance > 0) setCurrent(Math.round((row.scrollLeft * (cats.length - 1)) / distance))
          }}
        >
          {cats.map((card, i) => (
            <button
              key={card.image}
              aria-current={current === i}
              aria-label={zh ? `查看${card.title[lang]}卡片` : `View ${card.title[lang]} card`}
              onClick={(e) => open(cats, i, e.currentTarget)}
            >
              <span className={s.art}>
                <img src={card.art} alt={card.trait[lang]} />
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M6 2h8v2h2v2h2v8h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2zm0 2v2H4v8h2v2h8v-2h2V6h-2V4zM9 6h2v3h3v2h-3v3H9v-3H6V9h3zm7 9h2v2h2v2h2v3h-3v-2h-2v-2h-2v-2h1z"
                  />
                </svg>
              </span>
              <b>{card.title[lang]}</b>
              <span className={s.mark}>{zh ? '普通' : 'COMMON'}</span>
            </button>
          ))}
        </div>
        <div className={s.strip}>
          <Arrow previous label={zh ? '上一只' : 'Previous cat'} onClick={() => slide(-1)} />
          <output>{position(current, cats.length)}</output>
          <Arrow label={zh ? '下一只' : 'Next cat'} onClick={() => slide(1)} />
        </div>
      </section>
      <section className={s.rarity}>
        <small>{zh ? '五档稀有度' : 'FIVE RARITY TIERS'}</small>
        <h2>{zh ? '你的发现有多稀有？' : 'How rare is your discovery?'}</h2>
        <p>
          {zh
            ? '看看卡框上的星星。稀有度表示游戏中的收集难度，与现实保护等级无关。'
            : 'Count the stars on the frame. Rarity tells you how hard a species is to collect in the game, not its conservation status.'}
        </p>
        <div className={s.tiers}>
          {tiers.map((card, i) => (
            <button
              key={card.image}
              aria-label={
                zh
                  ? `查看${card.title[lang]}卡片 · ${card.name[lang]}`
                  : `View ${card.title[lang]} card · ${card.name[lang]}`
              }
              onClick={(e) => open(tiers, i, e.currentTarget)}
            >
              <img src={card.image} alt="" width={840} height={1120} />
              <b>{card.title[lang]}</b>
            </button>
          ))}
        </div>
      </section>
      <Discovery zh={zh} />
      {selection && <Details zh={zh} selection={selection} setSelection={setSelection} />}
    </section>
  )
}
