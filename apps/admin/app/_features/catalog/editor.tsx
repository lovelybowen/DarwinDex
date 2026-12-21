import { ContentLanguage } from '../../_ui/content-language'
import { ActionBar } from '../../_ui/action-bar'
import { confirmDiscard, useLeaveGuard } from '../../_lib/leave-guard'
import { InfoIcon } from './finders'
import { Suggestions } from './suggestions'
import { overall } from '@darwindex/ui/stats'
import { useEffect, useState } from 'react'
import type { Translate, Species } from './identity'
import { Artwork } from './artwork'
import { Range } from './range'
import { primary, axes, type Editing, type Content } from './editing'
import { Conflict } from './conflict'
import { Status } from './source'
import css from './catalog.module.css'
import ui from './species.module.css'

export type Tab = 'guide' | 'facts' | 'artwork' | 'sources' | 'ai'
export function editorTab(readOnly: boolean): Tab {
  const tab = new URLSearchParams(window.location.search).get('tab')
  if (tab === 'facts' || tab === 'artwork' || tab === 'sources' || (tab === 'ai' && !readOnly))
    return tab
  return 'guide'
}

const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
export function Editor({
  mode,
  switchMode,
  preview,
  t,
  editing,
  record,
  back,
}: {
  mode: 'view' | 'edit'
  switchMode: (tab: Tab) => void
  preview: (tab: Tab) => void
  t: Translate
  editing: Editing
  record: Species
  back: () => void
}) {
  const readOnly = mode === 'view'
  const { busy, change, latest, categories, saveDraft, message } = editing
  const { content, version } = editing.draft!
  const { language, setLanguage } = editing
  const [tab, setTab] = useState<Tab>(() => editorTab(readOnly))
  useLeaveGuard(editing.dirty, t)
  const [aiOpened, setAiOpened] = useState(tab === 'ai')
  useEffect(() => {
    const path = window.location.pathname
    function restore() {
      if (window.location.pathname !== path) return
      const next = editorTab(readOnly)
      if (next === 'ai') setAiOpened(true)
      setTab(next)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [readOnly])
  function selectTab(next: Tab) {
    if (next === tab) return
    if (next === 'ai') setAiOpened(true)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', next)
    window.history.pushState(null, '', url)
    editing.clear()
    setTab(next)
    window.scrollTo(0, 0)
  }
  const tabs: [Tab, string][] = [
    ['guide', t('Field guide & attributes', '图鉴资料与属性')],
    ['facts', t('Facts & clues', '小知识与线索')],
    ['artwork', t('Artwork', '标准图与剪影')],
    ['sources', t('Sources & range', '出处与分布')],
  ]
  if (!readOnly) tabs.push(['ai', t('AI assistance', 'AI 辅助')])
  const { stats, categoryId, rarity } = content
  const invalidStats = stats.some((n) => n !== null && (!Number.isInteger(n) || n < 1 || n > 100))
  const ovr = !invalidStats && stats.every((n) => n !== null) ? overall(stats) : '—'
  const name = t(content.name.en, content.name.zh).trim() || record.scientificName
  const { dirty } = editing
  const complete = (items: Content['facts']) =>
    items.filter((item) => item.en.trim() && item.zh.trim()).length
  function update(fields: Partial<Content>) {
    if (!readOnly) change({ ...content, ...fields })
  }
  const languages = <ContentLanguage t={t} value={language} onChange={setLanguage} />
  function translated(field: 'name' | 'introduction' | 'trait', label: string) {
    const value = content[field]
    const props = {
      readOnly,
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
        {items.length === 0 && (
          <small>
            {facts ? t('No facts yet.', '尚未添加小知识。') : t('No clues yet.', '尚未添加线索。')}
          </small>
        )}
        {items.map((item, index) => (
          <div className={css.item} key={index}>
            {index + 1}
            <input
              lang={language}
              readOnly={readOnly}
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
            {!readOnly && (
              <button
                type="button"
                className={css.choice}
                aria-label={
                  t('Remove both languages', '移除两种语言') + ' · ' + label + ' ' + (index + 1)
                }
                onClick={() => update({ [field]: items.filter((_, i) => i !== index) })}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path stroke="currentColor" strokeWidth="2" d="M3 3L13 13M3 13L13 3" />
                </svg>
              </button>
            )}
          </div>
        ))}
        <div className="row">
          <small>
            {complete(items)} {t('complete', '已完成')} · {facts ? 5 : 3} {t('required', '条起')}
          </small>
          {!readOnly && (
            <button
              className={css.secondary}
              type="button"
              disabled={items.length >= max}
              onClick={() => update({ [field]: [...items, { en: '', zh: '' }] })}
            >
              {facts ? t('+ Add fact', '+ 加小知识') : t('+ Add clue', '+ 加线索')}
            </button>
          )}
        </div>
      </section>
    )
  }
  const props = { record, editing, t, name }
  return (
    <>
      <div className={`${ui.workflow} ${ui.editor}`}>
        <div className={ui.title}>
          <h1>{name}</h1>
          <Status t={t} record={record} />
          {version > 0 && (
            <small>
              {record.state === 'draft' ? t('Version ', '版本 ') : t('Draft version ', '草稿版本 ')}
              {version}
            </small>
          )}
          {!version && record.state !== 'draft' && <small>{t('Published data', '已发布资料')}</small>}
          {readOnly && <small>{t('Read only', '只读')}</small>}
        </div>
        <dl className={ui.identity} aria-label={t('Basic information', '基本信息')}>
          <div>
            <dt>{t('Scientific name', '学名')}</dt>
            <dd>{record.scientificName}</dd>
          </div>
          <div>
            <dt>{t('Synonyms', '其他学名')}</dt>
            <dd>{record.synonyms.join(', ') || '—'}</dd>
          </div>
          <div>
            <dt>{t('Source ID', '外部编号')}</dt>
            <dd>{record.sourceIds.join(', ') || '—'}</dd>
          </div>
          <div>
            <dt>{t('Stable ID', '物种编号')}</dt>
            <dd>{record.speciesId}</dd>
          </div>
        </dl>
        <nav className={css.path} aria-label={t('Species details', '物种资料')}>
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-pressed={tab === key}
              onClick={() => selectTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className={ui.artPage} hidden={tab !== 'artwork'}>
          <Artwork {...props} readOnly={readOnly} openSources={() => selectTab('sources')} back={back} />
        </div>
        <div className={ui.rangePage} hidden={tab !== 'sources'}>
          <Range {...props} readOnly={readOnly} back={back} embedded />
        </div>
        {aiOpened && (
          <div className={ui.aiPage} hidden={tab !== 'ai'}>
            <Suggestions
              {...props}
              invalidStats={invalidStats}
              openSources={() => selectTab('sources')}
              back={back}
            />
          </div>
        )}
        {(tab === 'guide' || tab === 'facts') && (
          <form
            id="species-draft"
            className={tab === 'guide' ? ui.guide : undefined}
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy && !readOnly && dirty && !invalidStats) saveDraft(record.speciesId)
            }}
          >
            <fieldset disabled={busy} className={tab === 'guide' ? ui.panels : css.stack}>
              {tab === 'facts' ? (
                <>
                  <div className={ui.bar}>
                    <div className={`note ${ui.entryTip}`} role="note">
                      <InfoIcon />
                      {t(
                        'Complete each entry in both languages. Keep the species name out of clues.',
                        '每条内容都要填写中英文，线索中请勿透露物种名称。',
                      )}
                    </div>
                    {languages}
                  </div>
                  <div className={css.columns}>
                    {rows('facts')}
                    {rows('clues')}
                  </div>
                </>
              ) : (
                <>
                  <section>
                    <div className={ui.bar}>
                      <h2>{t('Field guide', '图鉴资料')}</h2>
                      {languages}
                    </div>
                    <div className={css.columns}>
                      {translated('name', t('Common name', '常用名'))}
                      <label>
                        {t('Category', '分类')}
                        <select
                          disabled={readOnly}
                          value={categoryId ?? ''}
                          onChange={(e) => update({ categoryId: e.target.value || null })}
                        >
                          <option value="">{readOnly ? '—' : t('Select a category', '选择分类')}</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id} disabled={!c.enabled}>
                              {t(c.en, c.zh)}
                              {!c.enabled && t(' (disabled)', ' (已停用)')}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {translated('introduction', t('Introduction', '物种说明'))}
                    {translated('trait', t('Species trait', '物种性状'))}
                  </section>
                  <section>
                    <div className={ui.bar}>
                      <h2>{t('Game attributes', '游戏属性')}</h2>
                      <output className={ui.ovr}>OVR {ovr} / 100</output>
                    </div>
                    <label>
                      {t('Current tier', '稀有度')}
                      <select
                        disabled={readOnly}
                        value={rarity ?? ''}
                        onChange={(e) =>
                          update({ rarity: (e.target.value || null) as Content['rarity'] })
                        }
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
                    {!readOnly && record.state !== 'draft' && (
                      <small>
                        {t(
                          'Only new cards use the published tier. Existing cards keep their tier and XP.',
                          '发布后仅新卡使用新档，已有卡片的稀有度和经验值不变。',
                        )}
                      </small>
                    )}
                    <div className={ui.stats}>
                      {axes.map((axis, i) => (
                        <label key={axis}>
                          {axis}
                          <input
                            readOnly={readOnly}
                            type="number"
                            placeholder={readOnly ? '—' : '1–100'}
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
                    </div>
                  </section>
                </>
              )}
            </fieldset>
          </form>
        )}
        {(tab === 'guide' || tab === 'facts') && (
          <ActionBar className={ui.footer}>
            <button type="button" className={css.secondary} disabled={busy} onClick={back}>
              {t('Back to list', '返回列表')}
            </button>
            {message ??
              ((busy || readOnly || dirty) && (
                <small aria-live="polite" className={dirty ? ui.unsaved : undefined}>
                  {busy
                    ? t('Please wait…', '请稍候…')
                    : readOnly
                      ? t('Read only', '只读模式')
                      : invalidStats
                        ? t(
                            'Enter whole numbers from 1 to 100 under Game attributes.',
                            '请在游戏属性中填写 1 到 100 的整数。',
                          )
                        : t(
                            'Unsaved changes. Save before previewing.',
                            '有未保存的修改，保存后可预览。',
                          )}
                </small>
              ))}
            <div className={ui.buttons}>
              {dirty && !readOnly && (
                <button
                  type="button"
                  className={css.dangerAction}
                  disabled={busy}
                  onClick={() => {
                    if (confirmDiscard(t)) editing.discardDraft()
                  }}
                >
                  {t('Discard changes', '放弃修改')}
                </button>
              )}
              {readOnly ? (
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => switchMode(tab)}
                >
                  {t('Edit', '编辑')}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy || dirty}
                    title={
                      dirty ? t('Save the draft before previewing.', '请先保存草稿再预览。') : undefined
                    }
                    className={dirty ? css.secondary : primary}
                    onClick={() => preview(tab)}
                  >
                    {t('Preview', '预览')}
                  </button>
                  <button
                    type="submit"
                    form="species-draft"
                    disabled={busy || !dirty || invalidStats}
                    title={
                      !dirty
                        ? t('No changes', '尚无修改')
                        : invalidStats
                          ? t('Check the six scores.', '请检查六项属性。')
                          : undefined
                    }
                    className={primary}
                  >
                    {t('Save draft', '保存草稿')}
                  </button>
                </>
              )}
            </div>
          </ActionBar>
        )}
      </div>
      {latest && <Conflict t={t} editing={editing} />}
    </>
  )
}
