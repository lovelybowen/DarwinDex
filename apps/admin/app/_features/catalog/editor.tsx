import { Suggestions } from './suggestions'
import { Preview } from './preview'
import type { Review } from './editing'
import { overall } from '@darwindex/ui/stats'
import { useState } from 'react'
import type { Translate, Species } from './identity'
import { Artwork, Picture } from './artwork'
import { Range } from './range'
import { primary, axes, type Editing, type Content } from './editing'
import { Conflict } from './conflict'
import { Status } from './source'
import css from './catalog.module.css'

const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
export function Editor({
  initial,
  release,
  t,
  editing,
  record,
  back,
}: {
  initial?: Review
  release: () => void
  t: Translate
  editing: Editing
  record: Species
  back: () => void
}) {
  const { busy, change, latest, categories, saveDraft, message } = editing
  const { content, version } = editing.draft!
  const { language, setLanguage, more, setMore } = editing
  const [review, setReview] = useState<Review | undefined>(initial)
  const [ai, setAI] = useState<'new' | 'review'>()
  const [art, setArt] = useState(false)
  const [sources, setSources] = useState(false)
  const { selected, candidate } = editing.assets!
  function navigate(change: () => void) {
    editing.clear()
    change()
    window.scrollTo(0, 0)
  }
  const openSources = () => navigate(() => setSources(true))
  const { stats, categoryId, rarity } = content
  const ovr = stats.every((n) => n !== null) ? overall(stats) : '-'
  const name = t(content.name.en, content.name.zh) || record.scientificName
  function switchPage() {
    setMore(!more)
    window.scrollTo(0, 0)
  }
  function update(fields: Partial<Content>) {
    change({ ...content, ...fields })
  }
  const languages = (
    <div className={more ? css.actions : css.path}>
      {(['en', 'zh'] as const).map((code) => (
        <button
          type="button"
          key={code}
          className={more ? css.choice : undefined}
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
        >
          {code === 'en' ? 'English' : t('Simplified Chinese', '简体中文')}
        </button>
      ))}
      {more && (
        <button type="button" onClick={openSources}>
          {t('Check sources', '核对出处')}
        </button>
      )}
    </div>
  )
  function translated(field: 'name' | 'introduction' | 'trait', label: string) {
    const value = content[field]
    const props = {
      maxLength: 2000,
      value: value[language],
      lang: language,
      onChange: (e: { target: { value: string } }) =>
        update({ [field]: { ...value, [language]: e.target.value } }),
    }
    return (
      <label>
        {label}
        {field === 'introduction' ? <textarea rows={3} {...props} /> : <input {...props} />}
      </label>
    )
  }
  function rows(field: 'facts' | 'clues') {
    const facts = field === 'facts'
    const max = facts ? 10 : 5
    const items = content[field]
    const label = facts ? t('Fact', '小知识') : t('Clue', '线索')
    return (
      <section>
        <h2>
          {facts ? t('Facts · 5-10', '小知识 · 5-10') : t('Discovery clues · 3-5', '发现线索 · 3-5')}
        </h2>
        {items.map((item, index) => (
          <div className={css.item} key={index}>
            {index + 1}
            <input
              lang={language}
              aria-label={label + ' ' + (index + 1)}
              maxLength={2000}
              value={item[language]}
              onChange={(e) =>
                update({
                  [field]: items.map((row, i) =>
                    index === i ? { ...row, [language]: e.target.value } : row,
                  ),
                })
              }
            />
            <button
              type="button"
              className={css.choice}
              aria-label={t('Remove both languages', '移除两种语言') + ' · ' + label + ' ' + (index + 1)}
              onClick={() => update({ [field]: items.filter((_, i) => i !== index) })}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path stroke="currentColor" strokeWidth="2" d="M3 3L13 13M3 13L13 3" />
              </svg>
            </button>
          </div>
        ))}
        <div className="row">
          <small>
            {items.filter((x) => x.en.trim() && x.zh.trim()).length} {t('complete', '已完成')} ·{' '}
            {facts ? 5 : 3} {t('required', '条起')}
          </small>
          <button
            className={css.choice}
            type="button"
            disabled={items.length >= max}
            onClick={() => update({ [field]: [...items, { en: '', zh: '' }] })}
          >
            {facts ? t('+ Add fact', '+ 加小知识') : t('+ Add clue', '+ 加线索')}
          </button>
        </div>
      </section>
    )
  }
  const props = { record, editing, t, name }
  if (review)
    return (
      <Preview
        release={release}
        {...props}
        initial={review}
        back={() => navigate(() => setReview(undefined))}
      />
    )
  if (ai || art || sources)
    return (
      <>
        {ai && (
          <div hidden={art || sources}>
            <Suggestions
              {...props}
              initial={ai}
              openArtwork={() => navigate(() => setArt(true))}
              openSources={openSources}
              back={() => navigate(() => setAI(undefined))}
            />
          </div>
        )}
        {art && (
          <div hidden={sources}>
            <Artwork {...props} openSources={openSources} back={() => navigate(() => setArt(false))} />
          </div>
        )}
        {sources && <Range {...props} back={() => navigate(() => setSources(false))} />}
      </>
    )
  return (
    <>
      <form
        className={css.stack}
        onSubmit={(e) => {
          e.preventDefault()
          saveDraft(record.speciesId)
        }}
      >
        <div className="row">
          <div>
            <h1>{more ? t('Facts & clues', '小知识与线索') : name}</h1>
            <small>
              {more && name + ' · '}
              {record.speciesId} · <Status t={t} record={record} /> · {t('Draft', '草稿')} {version}
            </small>
          </div>
          <div className={css.actions}>
            <button
              type="button"
              className={css.secondary}
              disabled={busy}
              onClick={more ? switchPage : back}
            >
              {t('Back', '返回')}
            </button>
            {!more && (
              <button
                type="button"
                disabled={busy}
                className={css.secondary}
                onClick={() => navigate(() => setAI('new'))}
              >
                {record.state === 'draft'
                  ? t('Generate with AI', '生成建议')
                  : t('New AI draft', '新建 AI 草稿')}
              </button>
            )}
            {!more && (
              <button type="button" className={css.secondary} disabled={busy} onClick={openSources}>
                {t('Sources & range', '出处与分布')}
              </button>
            )}
            <button disabled={busy} className={more ? primary : css.secondary}>
              {more ? t('Save changes', '保存修改') : t('Save draft', '保存草稿')}
            </button>
            {!more && (
              <button
                type="button"
                disabled={busy || editing.dirty}
                className={primary}
                onClick={() =>
                  editing.review(record.speciesId, (result) => navigate(() => setReview(result)))
                }
              >
                {t('Preview', '预览')}
              </button>
            )}
          </div>
        </div>
        {editing.dirty && !more && (
          <small>{t('Save the draft to preview changes.', '保存草稿后可预览修改。')}</small>
        )}
        {message}
        <fieldset className={css.stack} disabled={busy}>
          {more ? (
            <>
              {languages}
              <div className={css.columns}>
                {rows('facts')}
                <div className={css.stack}>
                  {rows('clues')}
                  <div className="note warn">
                    {t(
                      'Keep clues anonymous in both languages. Incomplete translations can be saved as drafts but block publication.',
                      '线索不能含有物种名称。两种语言的资料不全时可暂存草稿，不能发布。',
                    )}
                  </div>
                  <div className="note">
                    {t(
                      'Verify the source and translation of every item before approval.',
                      '审核前请核对每条资料的出处和两种语言的说明。',
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className={css.split}>
              <div className={css.stack}>
                <section>
                  <h2>{t('Identity', '物种信息')}</h2>
                  <div className={css.columns}>
                    <label>
                      {t('Stable ID', '物种编号')}
                      <input readOnly value={record.speciesId} />
                    </label>
                    <label>
                      {t('Category', '分类')}
                      <select
                        value={categoryId ?? ''}
                        onChange={(e) => update({ categoryId: e.target.value || null })}
                      >
                        <option value="">-</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id} disabled={!c.enabled}>
                            {t(c.en, c.zh)}
                            {!c.enabled && t(' (disabled)', ' (已停用)')}
                          </option>
                        ))}
                      </select>
                    </label>
                    {translated(
                      'name',
                      t('Common name', '常用名') +
                        ' · ' +
                        (language === 'en' ? 'English' : t('Simplified Chinese', '简体中文')),
                    )}
                    <label>
                      {t('Scientific name', '学名')}
                      <input readOnly value={record.scientificName} />
                    </label>
                  </div>
                  <label>
                    {t('Identification matches', '识别名称')}
                    <input readOnly value={[record.scientificName, ...record.synonyms].join(' · ')} />
                  </label>
                </section>
                <section>
                  <h2>{t('Field guide', '图鉴资料')}</h2>
                  {languages}
                  {translated('introduction', t('Introduction', '物种说明'))}
                  {translated('trait', t('Species trait', '物种性状'))}
                  <div className={css.actions}>
                    <button type="button" className={css.secondary} onClick={switchPage}>
                      {content.facts.length}{' '}
                      {t(content.facts.length === 1 ? 'fact' : 'facts', '条小知识')}
                    </button>
                    <button type="button" className={css.secondary} onClick={switchPage}>
                      {content.clues.length} {t(content.clues.length === 1 ? 'clue' : 'clues', '条线索')}
                    </button>
                    <button
                      className={css.secondary}
                      type="button"
                      onClick={() => navigate(() => setAI('review'))}
                    >
                      {t('AI review', '复核建议')}
                    </button>
                  </div>
                </section>
              </div>
              <div className={css.stack}>
                <section>
                  <h2>{t('Standard artwork', '标准图')}</h2>
                  {selected ? (
                    <div className={css.actions}>
                      <Picture value={selected.illustration} size={110} label={t('Current', '当前')} />
                      <div>
                        {name}
                        <small>{record.scientificName}</small>
                        <small>
                          {rarity} · OVR {ovr}
                        </small>
                      </div>
                    </div>
                  ) : (
                    <small>
                      {candidate
                        ? t('Candidate ready for review', '候选素材待审核')
                        : t('No illustration or silhouette yet', '尚无标准图和剪影')}
                    </small>
                  )}
                  <div>
                    <button type="button" onClick={() => navigate(() => setArt(true))}>
                      {t('Manage artwork', '管理素材')}
                    </button>
                  </div>
                </section>
                <section>
                  <h2>{t('Game attributes', '游戏属性')}</h2>
                  <label>
                    {t('Current tier', '稀有度')}
                    <select
                      value={rarity ?? ''}
                      onChange={(e) => update({ rarity: (e.target.value || null) as Content['rarity'] })}
                    >
                      <option value="">-</option>
                      {tiers.map((tier, i) => (
                        <option key={tier} value={tier}>
                          {t(
                            tier[0]!.toUpperCase() + tier.slice(1),
                            ['普通', '不常见', '稀有', '史诗', '传说'][i]!,
                          )}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className={css.stats}>
                    {axes.map((axis, i) => (
                      <label key={axis}>
                        {axis}
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={stats[i] ?? ''}
                          onChange={(e) =>
                            update({
                              stats: stats.map((n, j) =>
                                j === i ? (e.target.value === '' ? null : Number(e.target.value)) : n,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                    <div>
                      {t('Calculated OVR', '计算 OVR')}
                      <output>{ovr} / 100</output>
                    </div>
                  </div>
                </section>
                <div className="note">
                  {t(
                    'Verify translations, sources and attributes before publishing.',
                    '发布前请核对两种语言的资料、出处和属性。',
                  )}
                </div>
              </div>
            </div>
          )}
        </fieldset>
      </form>
      {latest && <Conflict t={t} editing={editing} />}
    </>
  )
}
