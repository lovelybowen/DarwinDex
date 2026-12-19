import { rarity } from '@darwindex/ui/rarity'
import { useState } from 'react'
import type { Translate } from './identity'
import { axes, Modal, type Content, type Editing, type Generation } from './editing'
import css from './catalog.module.css'

type Item = { label: string; current: string; proposed: string; apply: (content: Content) => void }

export function CompareSuggestions({
  editing,
  t,
  job,
  retry,
  openSources,
  openArtwork,
}: {
  editing: Editing
  t: Translate
  job: NonNullable<Generation['job']>
  openArtwork: () => void
  openSources: () => void
  retry: (key: keyof typeof job.suggestions) => React.ReactNode
}) {
  const [item, compare] = useState<Item>()
  const { language, setLanguage, change } = editing
  const { content } = editing.draft!
  const { guide, facts, clues, scores } = job.suggestions
  const tier = (value: Content['rarity']) =>
    value ? t(rarity(value, true).label, rarity(value, false).label) : '-'
  const close = () => compare(undefined)
  function field(label: string, current: unknown, proposed: unknown, apply: Item['apply']) {
    const value = String(current ?? '')
    const suggestion = String(proposed)
    return (
      <div className="row" key={label}>
        <span>{label}</span>
        <button
          type="button"
          aria-label={t('Compare', '对比') + ' · ' + label}
          onClick={() => compare({ label, current: value, proposed: suggestion, apply })}
        >
          {value === suggestion ? t('Matches draft', '与草稿相同') : t('Compare with AI', '对比建议')}
        </button>
      </div>
    )
  }
  function list(key: 'facts' | 'clues', rows: Content['facts'] | undefined) {
    const title = key === 'facts' ? t('Facts', '小知识') : t('Discovery clues', '发现线索')
    return (
      <section>
        <h2>
          {title} {rows?.length}
        </h2>
        {rows?.map((row, i) =>
          field(
            title + ' ' + (i + 1) + ' · ' + language,
            content[key][i]?.[language],
            row[language],
            (next) => {
              while (next[key].length <= i) next[key].push({ en: '', zh: '' })
              next[key][i]![language] = row[language]
            },
          ),
        )}
        {retry(key)}
      </section>
    )
  }
  return (
    <div className={css.split}>
      <div className={css.stack}>
        <section>
          <h2>{t('Field guide', '图鉴资料')}</h2>
          <div className={css.path}>
            <button aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
              English
            </button>
            <button aria-pressed={language === 'zh'} onClick={() => setLanguage('zh')}>
              {t('Simplified Chinese', '简体中文')}
            </button>
          </div>
          {guide && (
            <>
              <div className={css.highlight}>
                <small>{t('Your draft', '当前草稿')}</small>
                {content.introduction[language] || '-'}
                {field(
                  t('Introduction', '物种说明') + ' · ' + language,
                  content.introduction[language],
                  guide.introduction[language],
                  (next) => {
                    next.introduction[language] = guide.introduction[language]
                  },
                )}
              </div>
              {field(
                t('Trait', '性状') + ' · ' + language,
                content.trait[language],
                guide.trait[language],
                (next) => {
                  next.trait[language] = guide.trait[language]
                },
              )}
            </>
          )}
          {retry('guide')}
        </section>
        <section>
          <h2>{t('Suggested scores', '建议评分')}</h2>
          {scores && (
            <>
              <div className={css.plate}>
                <b>
                  {tier(scores.rarity)} · OVR {scores.ovr} / 100
                </b>
                {axes.map((axis, i) => axis + ' ' + scores.stats[i]).join(' · ')}
                <small>
                  {t('Encounter, range, photography, season, alertness', '遇见、范围、拍摄、季节、警觉')}{' '}
                  · {scores.difficulty.join(' / ')} · {scores.weighted} / 5
                </small>
              </div>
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
          {retry('scores')}
        </section>
      </div>
      <div className={css.stack}>
        {list('clues', clues)}
        <section>
          <h2>{t('Artwork · Separate step', '独立备图')}</h2>
          <small>
            {editing.assets?.selected
              ? t('Selection preserved', '已保留当前素材')
              : t('No artwork selected', '尚未选择素材')}
          </small>
          <button className={css.choice} onClick={openArtwork}>
            {t('Manage artwork', '管理素材')}
          </button>
        </section>
        <section>
          <h2>{t('Release checks', '发布检查')}</h2>
          <div className={css.lines}>
            <div>
              {t('Sources', '资料出处')}
              <button onClick={openSources}>{t('Check sources', '核对出处')}</button>
            </div>
            <div>
              {t('English + Chinese', '英文与中文')}
              <b>{t('Review required', '需审核')}</b>
            </div>
          </div>
        </section>
        {list('facts', facts)}
        <div className="note">
          {t(
            'Check both languages before saving. Artwork and publication are separate steps.',
            '请核对两种语言后保存。图片制作和发布需另行操作。',
          )}
        </div>
      </div>
      {item && (
        <Modal title={t('Replace this field?', '替换这一项？')} close={close}>
          <small>{item.label}</small>
          <div className={css.plate}>
            <b>{t('YOUR EDIT', '当前内容')}</b>
            {item.current || '-'}
          </div>
          <div className={css.plate}>
            <b>{t('NEW AI SUGGESTION', 'AI 建议')}</b>
            {item.proposed}
          </div>
          <div className="note warn">
            {t(
              'Only this field will change. Check the translation again.',
              '只更改当前项，请再次核对翻译。',
            )}
          </div>
          <div className={css.actions}>
            <button data-cancel className={css.secondary} onClick={close}>
              {t('Keep my edit', '保留原值')}
            </button>
            <button
              className={css.replace}
              onClick={() => {
                const next = structuredClone(content)
                item.apply(next)
                change(next)
                close()
              }}
            >
              {t('Replace value', '替换当前值')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
