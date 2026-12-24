import { useState, useRef, useEffect } from 'react'
import { filterCount, type Filters } from './filters'
import { rarity, rarityOptions } from '../cards'
import { Dialog } from '../../_ui/dialog'
import s from './dex-filters.module.css'

const categories: Record<NonNullable<Filters['category']>, [string, string]> = {
  mammals: ['哺乳动物', 'Mammals'],
  birds: ['鸟类', 'Birds'],
  reptiles: ['爬行动物', 'Reptiles'],
  amphibians: ['两栖动物', 'Amphibians'],
  fish: ['鱼类', 'Fish'],
  insects: ['昆虫', 'Insects'],
  arachnids: ['蛛形动物', 'Arachnids'],
  crustaceans: ['甲壳动物', 'Crustaceans'],
  mollusks: ['软体动物', 'Mollusks'],
  others: ['其他动物', 'Others'],
}
const orderNames = {
  recent: ['最近发现', 'Recent'],
  rarity: ['稀有度', 'Rarity'],
  ovr: ['OVR', 'OVR'],
} as const

const symbols = {
  filter: 'M1 3h3V1h4v2h7v2H8v2H4V5H1z M1 10h7V8h4v2h3v2h-3v2H8v-2H1z',
  recent:
    'M5 1h6v1h2v1h1v2h1v6h-1v2h-1v1h-2v1H5v-1H3v-1H2v-2H1V5h1V3h1V2h2z M5 3v1H4v1H3v6h1v1h1v1h6v-1h1v-1h1V5h-1V4h-1V3z M7 4h2v4h2v2H7z',
  rarity: 'M7 1h2v3h2v2h2v1h2v2h-2v1h-2v2H9v3H7v-3H5v-2H3V9H1V7h2V6h2V4h2z',
  ovr: 'M1 9h3v5H1z M6 6h3v8H6z M11 2h3v12h-3z',
  close: 'M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z',
  check: 'M1 7h3v2h2v2h1V9h2V7h2V5h2V3h2v4h-2v2h-2v2H9v2H7v1H5v-2H3v-2H1z',
}
function Glyph({ name }: { name: keyof typeof symbols }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
      <path fillRule="evenodd" d={symbols[name]} />
    </svg>
  )
}

function SortPicker({ english, filters, apply }: ToolsProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const sort = filters.sort ?? 'recent'
  const label = english ? 'Sort by' : '排序方式'
  const index = english ? 1 : 0
  useEffect(() => {
    if (!open) return
    function dismiss(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])
  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <div
      className={s.sort}
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') close()
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label={label + ' · ' + orderNames[sort][index]}
        onClick={() => setOpen(!open)}
      >
        <Glyph name={sort} />
        {orderNames[sort][index]}
      </button>
      {open && (
        <div className={s.orders} role="group" aria-label={label}>
          {(Object.keys(orderNames) as (keyof typeof orderNames)[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === sort}
              onClick={() => {
                close()
                if (id !== sort) apply({ ...filters, sort: id })
              }}
            >
              <Glyph name={id} />
              {orderNames[id][index]}
              {id === sort && <Glyph name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Choices<T extends string>({
  label,
  value,
  options,
  choose,
  color,
}: {
  color?: (id: T) => string | undefined
  label: string
  value: T
  options: Partial<Record<T, string>>
  choose: (value: T) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className={s.choices}>
        {(Object.keys(options) as T[]).map((id) => (
          <button type="button" key={id} aria-pressed={id === value} onClick={() => choose(id)}>
            {color?.(id) && <span aria-hidden style={{ backgroundColor: color(id) }} />}
            {options[id]}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

type ToolsProps = {
  english: boolean
  filters: Filters
  apply: (filters: Filters) => void
}

export function DexTools({ english, filters, apply }: ToolsProps) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [editing, edit] = useState(false)
  const count = filterCount(filters)
  return (
    <>
      <div className={s.tools}>
        <button type="button" data-active={count > 0} aria-haspopup="dialog" onClick={() => edit(true)}>
          <Glyph name="filter" />
          {tr('筛选', 'Filters')}
          {count > 0 && <span>({count})</span>}
        </button>
        <SortPicker english={english} filters={filters} apply={apply} />
      </div>
      {editing && (
        <DexFilters
          english={english}
          filters={filters}
          close={() => edit(false)}
          apply={(next) => {
            edit(false)
            apply({ ...next, sort: filters.sort })
          }}
        />
      )}
    </>
  )
}

export function DexFilters({
  english,
  filters,
  apply,
  close,
}: {
  english: boolean
  filters: Filters
  apply: (filters: Filters) => void
  close: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [draft, setDraft] = useState(filters)
  return (
    <Dialog className={s.dialog + ' ' + s.sheet} aria-labelledby="filters-title" onDismiss={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply(draft)
        }}
      >
        <div className={s.heading}>
          <h2 id="filters-title">
            <Glyph name="filter" />
            {tr('筛选', 'Filters')}
          </h2>
          <button type="button" onClick={close} aria-label={tr('关闭', 'Close')}>
            <Glyph name="close" />
          </button>
        </div>
        <div className={s.groups}>
          <Choices
            label={tr('收集状态', 'Collection')}
            value={draft.collection ?? 'all'}
            options={{
              all: tr('全部', 'All'),
              collected: tr('已收集', 'Collected'),
              undiscovered: tr('未收集', 'Undiscovered'),
            }}
            choose={(collection) => setDraft({ ...draft, collection })}
          />
          <Choices
            color={(tier) => (tier === 'any' ? undefined : rarity(tier, english).backgroundColor)}
            label={tr('稀有度', 'Rarity')}
            value={draft.rarity ?? 'any'}
            options={{ any: tr('全部', 'All'), ...rarityOptions(english) }}
            choose={(rarity) => setDraft({ ...draft, rarity: rarity === 'any' ? undefined : rarity })}
          />
          <Choices<keyof typeof categories | 'any'>
            label={tr('动物分类', 'Category')}
            value={draft.category ?? 'any'}
            options={{
              any: tr('全部', 'All'),
              ...Object.fromEntries(Object.entries(categories).map(([id, name]) => [id, tr(...name)])),
            }}
            choose={(category) =>
              setDraft({ ...draft, category: category === 'any' ? undefined : category })
            }
          />
        </div>
        <div className={s.actions}>
          <button type="button" onClick={() => setDraft({})}>
            {tr('重置', 'Reset')}
          </button>
          <button type="submit" className={s.apply}>
            {tr('确认筛选', 'APPLY')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
