import { useEffect, useRef, useState } from 'react'
import type { paths } from '@darwindex/contracts/player'
import { tiers } from './card-details'
import s from './dex.module.css'

type Query = NonNullable<paths['/v1/player/dex']['get']['parameters']['query']>
export type Filters = Omit<Query, 'after' | 'section'>
const categories: Record<NonNullable<Query['category']>, [string, string]> = {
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
export const orderNames = {
  recent: ['最近发现', 'Recent'],
  rarity: ['稀有度', 'Rarity'],
  ovr: ['OVR', 'OVR'],
} as const

function Choices<T extends string>({
  label,
  value,
  options,
  choose,
}: {
  label: string
  value: T
  options: Record<T, string>
  choose: (value: T) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className={s.choices}>
        {(Object.keys(options) as T[]).map((id) => (
          <button type="button" key={id} aria-pressed={id === value} onClick={() => choose(id)}>
            {options[id]}
          </button>
        ))}
      </div>
    </fieldset>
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
  function dismiss() {
    dialog.current?.close()
    close()
  }
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="filters-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          dialog.current?.close()
          apply({ ...draft, q: draft.q?.trim() || undefined })
        }}
      >
        <div className={s.heading}>
          <h2 id="filters-title">{tr('筛选和排序', 'Filter & sort')}</h2>
          <button type="button" onClick={dismiss} aria-label={tr('关闭', 'Close')}>
            ×
          </button>
        </div>
        <input
          type="search"
          maxLength={100}
          autoComplete="off"
          value={draft.q ?? ''}
          placeholder={tr('搜索已收集物种', 'Search collected species')}
          aria-label={tr('搜索已收集物种', 'Search collected species')}
          onChange={(e) => setDraft({ ...draft, q: e.target.value })}
        />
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
          label={tr('稀有度', 'Rarity')}
          value={draft.rarity ?? 'any'}
          options={
            {
              any: tr('不限档位', 'Any tier'),
              ...Object.fromEntries(
                Object.entries(tiers).map(([key, [zh]]) => [
                  key,
                  tr(zh, key[0]!.toUpperCase() + key.slice(1)),
                ]),
              ),
            } as Record<keyof typeof tiers | 'any', string>
          }
          choose={(rarity) => setDraft({ ...draft, rarity: rarity === 'any' ? undefined : rarity })}
        />
        <label>
          {tr('动物分类', 'Category')}
          <select
            value={draft.category ?? ''}
            onChange={(e) =>
              setDraft({ ...draft, category: (e.target.value || undefined) as Filters['category'] })
            }
          >
            <option value="">{tr('所有动物', 'All animals')}</option>
            {Object.entries(categories).map(([id, label]) => (
              <option key={id} value={id}>
                {tr(...label)}
              </option>
            ))}
          </select>
        </label>
        <Choices
          label={tr('排序方式', 'Sort by')}
          value={draft.sort ?? 'recent'}
          options={{ recent: tr(...orderNames.recent), rarity: tr(...orderNames.rarity), ovr: 'OVR' }}
          choose={(sort) => setDraft({ ...draft, sort })}
        />
        <button type="submit" className={s.apply}>
          {tr('应用', 'APPLY')}
        </button>
        <button type="button" className={s.reset} onClick={() => setDraft({})}>
          {tr('重置筛选', 'Reset filters')}
        </button>
      </form>
    </dialog>
  )
}
