import { missingValue } from '../../_lib/display'
import { Button } from '../../_ui/base/button'
import { useState } from 'react'
import type { Translate } from './identity'
import { axes, Modal, type Content, type Editing } from './editing'
import css from './catalog.module.css'

export function Conflict({ t, editing }: { t: Translate; editing: Editing }) {
  const { draft, latest, change, categories } = editing
  const [compare, setCompare] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  if (!draft || !latest) return null
  const mine = draft.content
  const current = latest.content
  const differences: {
    label: string
    before: string
    after: string
    apply: (value: Content) => void
  }[] = []
  function add(label: string, before: unknown, after: unknown, apply: (value: Content) => void) {
    if (before !== after)
      differences.push({
        label,
        before: String(before || missingValue),
        after: String(after || missingValue),
        apply,
      })
  }
  const category = (id: string | null) => {
    const item = categories.find((c) => c.id === id)
    return item ? t(item.en, item.zh) : id
  }
  if (current.categoryId !== mine.categoryId)
    differences.push({
      label: t('Category', '分类'),
      before: category(current.categoryId) ?? missingValue,
      after: category(mine.categoryId) ?? missingValue,
      apply: (v) => {
        v.categoryId = mine.categoryId
      },
    })
  add(t('Tier', '稀有度'), current.rarity, mine.rarity, (v) => {
    v.rarity = mine.rarity
  })
  axes.forEach((axis, i) =>
    add(axis, current.stats[i], mine.stats[i], (v) => {
      v.stats[i] = mine.stats[i]!
    }),
  )
  const labels = {
    name: t('Common name', '常用名'),
    introduction: t('Introduction', '物种说明'),
    trait: t('Species trait', '物种性状'),
  }
  for (const field of ['name', 'introduction', 'trait'] as const)
    for (const language of ['en', 'zh'] as const)
      add(labels[field] + ' · ' + language, current[field][language], mine[field][language], (v) => {
        v[field][language] = mine[field][language]
      })
  for (const field of ['facts', 'clues'] as const) {
    if (current[field].length === mine[field].length) {
      const label = field === 'facts' ? t('Fact', '小知识') : t('Clue', '线索')
      current[field].forEach((row, i) => {
        for (const language of ['en', 'zh'] as const) {
          const own = mine[field][i]![language]
          add(label + ' ' + (i + 1) + ' · ' + language, row[language], own, (v) => {
            v[field][i]![language] = own
          })
        }
      })
      continue
    }
    const show = (rows: Content['facts']) =>
      rows.map((row, i) => `${i + 1}. ${row.en} / ${row.zh}`).join('\n')
    add(
      field === 'facts' ? t('Facts', '小知识') : t('Clues', '线索'),
      show(current[field]),
      show(mine[field]),
      (v) => {
        v[field] = mine[field]
      },
    )
  }
  function apply() {
    const next = structuredClone(current)
    for (const diff of differences) if (chosen.includes(diff.label)) diff.apply(next)
    change(next, latest)
  }
  const close = () => change(mine)
  return (
    <Modal className="sm:max-w-3xl" close={close} title={t('Draft changed since opening', '草稿已更新')}>
      <div className="row">
        {t('Draft', '草稿')} {draft.version}
        <b>
          {t('Latest draft', '最新草稿')} {latest.version}
        </b>
      </div>
      {(compare ? differences : differences.slice(0, 1)).map(({ label, before, after }) => (
        <div key={label} className={css.compare}>
          <div className={css.plate}>
            <b>
              {t('Latest', '最新')} · {label}
            </b>
            {before}
          </div>
          <div className={css.plate}>
            <b>
              {t('Your unsaved edits', '未保存的修改')} · {label}
            </b>
            {after}
          </div>
          {compare && (
            <label className={css.toggle}>
              <input
                type="checkbox"
                checked={chosen.includes(label)}
                onChange={(e) =>
                  setChosen(e.target.checked ? [...chosen, label] : chosen.filter((x) => x !== label))
                }
              />
              {t('Use mine', '使用我的修改')} · {label}
            </label>
          )}
        </div>
      ))}
      <div className="note warn">
        {!differences.length
          ? t('The latest draft matches your edits.', '最新草稿与输入相同。')
          : compare
            ? t(
                'Unchecked fields keep the latest values. Review the draft before saving.',
                '未选项保留最新资料，请核对草稿后保存。',
              )
            : t(
                'Save blocked. Compare changes and reapply your edits to the latest draft. Nothing was overwritten.',
                '未保存。请核对最新草稿后重新应用修改。原资料未改动。',
              )}
      </div>
      <div className={css.actions}>
        <Button data-cancel variant="outline" onClick={close}>
          {t('Keep editing', '继续编辑')}
        </Button>
        {compare || !differences.length ? (
          <Button onClick={apply}>{t('Apply to draft', '应用到草稿')}</Button>
        ) : (
          <Button onClick={() => setCompare(true)}>{t('Compare changes', '核对修改')}</Button>
        )}
      </div>
    </Modal>
  )
}
