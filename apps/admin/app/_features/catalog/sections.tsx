import type { Translate } from './identity'
import css from './catalog.module.css'

const sections = [
  ['list', 'Catalog', '图鉴'],
  ['categories', 'Categories', '分类'],
  ['batches', 'Batch drafts', '批量建稿'],
  ['history', 'Versions', '版本'],
  ['rarity', 'Rarity review', '调档复核'],
  ['select', 'Select drafts', '选择草稿'],
] as const

type Section = (typeof sections)[number][0]
export type OpenSection = (section: Section) => void

export function Sections({
  t,
  current,
  busy,
  open,
}: {
  t: Translate
  current: Section
  busy: boolean
  open: OpenSection
}) {
  return (
    <nav className={css.path} aria-label={t('Species navigation', '物种')}>
      {sections.map(([section, en, zh]) => (
        <button
          key={section}
          type="button"
          aria-pressed={current === section}
          disabled={busy}
          onClick={() => open(section)}
        >
          {t(en, zh)}
        </button>
      ))}
    </nav>
  )
}
