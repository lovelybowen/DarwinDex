import { ContentLanguage } from '../../_ui/content-language'
import { rarity } from '@darwindex/ui/rarity'
import { useState } from 'react'
import type { Translate } from './identity'
import { axes, type Content, type Editing, type Generation } from './editing'
import css from './catalog.module.css'
import ui from './species.module.css'
import styles from './suggestions.module.css'

type Module = Exclude<NonNullable<Generation['job']>['module'], 'all'>

export function CompareSuggestions({
  editing,
  t,
  job,
  active,
  modules,
  select,
}: {
  editing: Editing
  t: Translate
  job: NonNullable<Generation['job']>
  active: Module
  modules: Record<Module, string>
  select: (key: Module) => void
}) {
  const [undo, setUndo] = useState<{ before: Content; after: Content; label: string }>()
  const { language, setLanguage, change } = editing
  const { content } = editing.draft!
  const { guide, facts, clues, scores } = job.suggestions
  const tier = (value: Content['rarity']) =>
    value ? t(rarity(value, true).label, rarity(value, false).label) : '-'
  function field(label: string, current: unknown, proposed: unknown, apply: (content: Content) => void) {
    const same = current === proposed
    const reversible = undo?.after === content && undo.label === label + language
    return (
      <div key={label} className={styles.comparison}>
        <b>{label}</b>
        <div>
          <small>{t('Current draft', '当前草稿')}</small>
          <span>{String(current ?? '') || '—'}</span>
        </div>
        <div className={styles.proposal}>
          <small>{t('AI suggestion', 'AI 建议')}</small>
          <span>{String(proposed)}</span>
        </div>
        {reversible ? (
          <button
            className={css.secondary}
            aria-label={t('Undo', '撤销') + ' · ' + label}
            onClick={() => {
              change(undo.before)
              setUndo(undefined)
            }}
          >
            {t('Undo', '撤销')}
          </button>
        ) : same ? (
          <small>{t('Unchanged', '已一致')}</small>
        ) : (
          <button
            className={css.secondary}
            aria-label={t('Apply', '采纳') + ' · ' + label}
            onClick={() => {
              const next = structuredClone(content)
              apply(next)
              setUndo({ before: content, after: next, label: label + language })
              change(next)
            }}
          >
            {t('Apply', '采纳')}
          </button>
        )}
      </div>
    )
  }
  function list(key: 'facts' | 'clues', rows: Content['facts'] | undefined) {
    const title = modules[key]
    return (
      <>
        {rows?.map((row, i) =>
          field(title + ' ' + (i + 1), content[key][i]?.[language], row[language], (next) => {
            while (next[key].length <= i) next[key].push({ en: '', zh: '' })
            next[key][i]![language] = row[language]
          }),
        )}
      </>
    )
  }
  return (
    <section className={styles.review}>
      <div className={ui.bar}>
        <nav className={css.path} aria-label={t('Suggestion groups', '建议分类')}>
          {(Object.keys(modules) as Module[]).map((key) => (
            <button key={key} aria-pressed={active === key} onClick={() => select(key)}>
              {modules[key]}
              {job.failed.includes(key) ? t(' · Failed', ' · 失败') : ''}
            </button>
          ))}
        </nav>
        {active !== 'scores' && <ContentLanguage t={t} value={language} onChange={setLanguage} />}
      </div>
      {job.failed.includes(active) || !job.suggestions[active] ? (
        <p role="alert">
          {t('No valid suggestions for this group. Retry it below.', '本组没有有效建议，请在下方重试。')}
        </p>
      ) : (
        <>
          {active === 'guide' && guide && (
            <>
              {field(
                t('Introduction', '物种说明'),
                content.introduction[language],
                guide.introduction[language],
                (next) => {
                  next.introduction[language] = guide.introduction[language]
                },
              )}
              {field(t('Trait', '物种性状'), content.trait[language], guide.trait[language], (next) => {
                next.trait[language] = guide.trait[language]
              })}
            </>
          )}
          {active === 'facts' && list('facts', facts)}
          {active === 'clues' && list('clues', clues)}
          {active === 'scores' && scores && (
            <>
              <small>
                {t('Suggested OVR', '建议 OVR')} {scores.ovr} / 100 ·{' '}
                {t('Encounter, range, photography, season, alertness', '遇见、范围、拍摄、季节、警觉')}{' '}
                {scores.difficulty.join(' / ')} · {scores.weighted} / 5
              </small>
              {field(t('Tier', '稀有度'), tier(content.rarity), tier(scores.rarity), (next) => {
                next.rarity = scores.rarity
              })}
              {axes.map((axis, i) =>
                field(axis, content.stats[i], scores.stats[i], (next) => {
                  next.stats[i] = scores.stats[i]!
                }),
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
