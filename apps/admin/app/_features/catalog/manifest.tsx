import type { Translate } from './identity'
import type { Publication } from './use-publication'
import css from './catalog.module.css'
import s from './publication.module.css'

type Row = NonNullable<Publication['manifest']>[number]
function fields(row: Row['before']) {
  if (!row) return {}
  const { card_profile, ...identity } = row
  const { fact, clue, ...profile } = card_profile ?? {}
  return {
    ...identity,
    ...profile,
    facts: profile.facts ?? fact,
    clues: profile.clues ?? clue,
  } as Record<string, unknown>
}
function format(value: unknown): string {
  if (value == null) return '—'
  if (Array.isArray(value)) return value.map(format).join(' · ')
  if (typeof value === 'object')
    return Object.entries(value)
      .filter(([, v]) => v != null)
      .map(([k, v]) => k + ' ' + format(v))
      .join(' / ')
  return String(value)
}
export function Manifest({
  record,
  t,
  detailed,
}: {
  record: Publication
  t: Translate
  detailed?: boolean
}) {
  const labels: Record<string, string> = {
    en: t('English name', '英文名'),
    zh: t('Chinese name', '中文名'),
    scientific_name: t('Scientific name', '学名'),
    synonyms: t('Synonyms', '其他学名'),
    source_ids: t('Source IDs', '外部编号'),
    collecting: t('Open', '开放'),
    category_id: t('Category', '分类'),
    rarity: t('Rarity', '档位'),
    stats: t('Scores', '属性'),
    introduction: t('Introduction', '介绍'),
    trait: t('Trait', '特性'),
    facts: t('Facts', '小知识'),
    clues: t('Clues', '线索'),
    artwork: t('Artwork and rights', '素材与授权'),
    distribution: t('Range', '分布'),
    source: t('Source', '出处'),
    rangeDigest: t('Map ID', '地图编号'),
    review: t('Review', '审核'),
    version: t('Draft', '草稿'),
    assets: t('Assets', '素材版本'),
  }
  return (
    <div className={s.manifest}>
      {detailed && (
        <div className={s.head}>
          <span>{t('Species', '物种')}</span>
          <span>{t('Changes', '变更')}</span>
          <span>{t('Player impact', '玩家影响')}</span>
        </div>
      )}
      {record.manifest?.map(({ id, before, after }) => {
        const old = fields(before),
          next = fields(after)
        const changes = [...new Set([...Object.keys(old), ...Object.keys(next)])].filter(
          (k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]),
        )
        const visible = changes.filter(
          (k) => !['review', 'assets', 'version', 'rangeDigest'].includes(k),
        )
        return (
          <details key={id}>
            <summary className={detailed ? s.head : undefined}>
              <span>
                {after && t(after.en, after.zh)}
                {!detailed && ' · '}
              </span>
              <span>
                {!before
                  ? t('New species', '新增物种')
                  : changes.length
                    ? (visible.length ? visible : changes).map((k) => labels[k] ?? k).join(' / ')
                    : t('Unchanged', '无变化')}
              </span>
              {detailed && (
                <span>
                  {!before
                    ? t('Collect now', '可收集')
                    : [
                        changes.includes('stats') && t('Updated OVR', '属性更新'),
                        changes.includes('rarity') && t('Rarity for new cards', '新卡档位'),
                        visible.some((key) => key !== 'stats' && key !== 'rarity') &&
                          t('Updated profile', '资料更新'),
                      ]
                        .filter(Boolean)
                        .join(' · ') || '-'}
                </span>
              )}
            </summary>
            <small>{id}</small>
            <div className={css.lines}>
              {(changes.length ? changes : Object.keys(next)).map((k) => (
                <div key={k}>
                  <span>{labels[k] ?? k}</span>
                  <span>
                    {before && changes.length > 0 && <del>{format(old[k])}</del>}
                    {format(next[k])}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )
      })}
    </div>
  )
}
