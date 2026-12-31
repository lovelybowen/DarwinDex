import {
  BookOpen,
  Lightbulb,
  ImageIcon,
  MapPinned,
  SlidersHorizontal,
  ChevronDown,
  Trash2,
} from 'lucide-react'
import { NativeSelect } from '../../_ui/base/native-select'
import { Textarea } from '../../_ui/base/textarea'
import { Input } from '../../_ui/base/input'
import { scrollToContentStart } from '../../_lib/scroll'
import { Button } from '../../_ui/base/button'
import { Regenerate } from './regenerate'
import { ContentLanguage } from '../../_ui/content-language'
import { ActionBar } from '../../_ui/action-bar'
import { confirmDiscard, useLeaveGuard } from '../../_lib/leave-guard'
import { InfoIcon } from './finders'
import { overall } from '@darwindex/ui/stats'
import { useEffect, useState } from 'react'
import type { Translate, Species } from './identity'
import { Artwork } from './artwork'
import { Range } from './range'
import { axes, type Editing, type Content } from './editing'
import { Conflict } from './conflict'
import { Status } from './source'
import css from './catalog.module.css'
import ui from './species.module.css'

export type Tab = 'guide' | 'facts' | 'artwork' | 'sources'
export function editorTab(): Tab {
  const tab = new URLSearchParams(window.location.search).get('tab')
  if (tab === 'facts' || tab === 'artwork' || tab === 'sources') return tab
  return 'guide'
}

const tabIcons = { guide: BookOpen, facts: Lightbulb, artwork: ImageIcon, sources: MapPinned }
const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
export function Editor({
  preview,
  t,
  editing,
  record,
  back,
}: {
  preview: (tab: Tab) => void
  t: Translate
  editing: Editing
  record: Species
  back: () => void
}) {
  const { busy, change, latest, categories, saveDraft, message } = editing
  const { content, version } = editing.draft!
  const { language, setLanguage } = editing
  const [tab, setTab] = useState<Tab>(() => editorTab())
  useLeaveGuard(editing.dirty, t)
  useEffect(() => {
    const path = window.location.pathname
    function restore() {
      if (window.location.pathname !== path) return
      const next = editorTab()
      setTab(next)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  function selectTab(next: Tab) {
    if (next === tab) return
    const url = new URL(window.location.href)
    url.searchParams.set('tab', next)
    window.history.pushState(null, '', url)
    editing.clear()
    setTab(next)
    scrollToContentStart()
  }
  const tabs: [Tab, string][] = [
    ['guide', t('Field guide & attributes', '图鉴资料与属性')],
    ['facts', t('Facts & clues', '小知识与线索')],
    ['artwork', t('Artwork', '物种剪影')],
    ['sources', t('Sources & range', '出处与分布')],
  ]

  const { stats, categoryId, rarity } = content
  const invalidStats = stats.some((n) => n !== null && (!Number.isInteger(n) || n < 1 || n > 100))
  const ovr = !invalidStats && stats.every((n) => n !== null) ? overall(stats) : '—'
  const name = t(content.name.en, content.name.zh).trim() || record.scientificName
  const { dirty } = editing
  useEffect(() => {
    if (!dirty || busy || invalidStats || latest || message) return
    const timer = setTimeout(() => saveDraft(record.speciesId), 2200)
    return () => clearTimeout(timer)
  }, [content, dirty, busy, invalidStats, latest, tab])
  const complete = (items: Content['facts']) =>
    items.filter((item) => item.en.trim() && item.zh.trim()).length
  function update(fields: Partial<Content>) {
    change({ ...content, ...fields })
  }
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
      <label className="grid min-w-0 gap-2">
        {label}
        {field === 'introduction' ? (
          <Textarea rows={5} className="min-h-32 resize-y leading-relaxed" {...props} />
        ) : (
          <Input {...props} />
        )}
      </label>
    )
  }
  const regeneration = { id: record.speciesId, t, editing }
  function rows(field: 'facts' | 'clues') {
    const facts = field === 'facts'
    const max = facts ? 10 : 5
    const items = content[field]
    const label = facts ? t('Fact', '小知识') : t('Clue', '线索')
    return (
      <section>
        <div className={ui.bar}>
          <h2>
            {facts ? t('Facts · 5-10', '小知识 · 5-10') : t('Discovery clues · 3-5', '发现线索 · 3-5')}
          </h2>
          <Regenerate {...regeneration} module={field} />
        </div>
        {items.length === 0 && (
          <small>
            {facts ? t('No facts yet.', '尚未添加小知识。') : t('No clues yet.', '尚未添加线索。')}
          </small>
        )}
        {items.map((item, index) => (
          <div className={css.item} key={index}>
            <span className="grid size-6 place-items-center rounded-full bg-muted text-xs tabular-nums">
              {index + 1}
            </span>
            <Textarea
              rows={2}
              className="min-h-16 resize-y"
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
            <Regenerate {...regeneration} module={field} index={index} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('Remove both languages', '移除两种语言') + ' · ' + label + ' ' + (index + 1)}
              onClick={() => update({ [field]: items.filter((_, i) => i !== index) })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <div className="row">
          <small>
            {complete(items)} {t('complete', '已完成')} · {facts ? 5 : 3} {t('required', '条起')}
          </small>
          <Button
            variant="outline"
            type="button"
            disabled={items.length >= max}
            onClick={() => update({ [field]: [...items, { en: '', zh: '' }] })}
          >
            {facts ? t('+ Add fact', '+ 加小知识') : t('+ Add clue', '+ 加线索')}
          </Button>
        </div>
      </section>
    )
  }
  const [expanded, setExpanded] = useState(false)
  const basic = t('Basic information', '基本信息')
  const props = { record, editing, t, name }
  return (
    <>
      <div className={`${ui.workflow} ${ui.editor}`}>
        <div className={ui.bar}>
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
            <Button
              variant="ghost"
              size="sm"
              aria-controls="species-identity"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {basic}
              <ChevronDown className={expanded ? 'rotate-180' : ''} />
            </Button>
          </div>
          {(tab === 'guide' || tab === 'facts') && (
            <ContentLanguage t={t} value={language} onChange={setLanguage} disabled={busy} />
          )}
        </div>
        <div id="species-identity" hidden={!expanded} className={ui.metadata}>
          <dl className={ui.identity} aria-label={basic}>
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
        </div>
        <nav className={css.path} aria-label={t('Species details', '物种资料')}>
          {tabs.map(([key, label]) => {
            const Icon = tabIcons[key]
            return (
              <Button
                variant="ghost"
                key={key}
                type="button"
                disabled={busy}
                aria-pressed={tab === key}
                onClick={() => selectTab(key)}
              >
                <Icon data-icon="inline-start" />
                {label}
              </Button>
            )
          })}
        </nav>
        <div className={ui.artPage} hidden={tab !== 'artwork'}>
          <Artwork {...props} openSources={() => selectTab('sources')} back={back} />
        </div>
        <div className={ui.rangePage} hidden={tab !== 'sources'}>
          <Range {...props} back={back} embedded />
        </div>
        {(tab === 'guide' || tab === 'facts') && (
          <form
            id="species-draft"
            className={tab === 'guide' ? ui.guide : undefined}
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy && dirty && !invalidStats) saveDraft(record.speciesId)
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
                      <h2 className={ui.heading}>
                        <BookOpen />
                        {t('Field guide', '图鉴资料')}
                      </h2>
                      <Regenerate {...regeneration} module="guide" />
                    </div>
                    <div className={css.columns}>
                      {translated('name', t('Common name', '常用名'))}
                      <label>
                        {t('Category', '分类')}
                        <NativeSelect
                          className="mt-2 w-full"
                          value={categoryId ?? ''}
                          onChange={(e) => update({ categoryId: e.target.value || null })}
                        >
                          <option value="">{t('Select a category', '选择分类')}</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id} disabled={!c.enabled}>
                              {t(c.en, c.zh)}
                              {!c.enabled && t(' (disabled)', ' (已停用)')}
                            </option>
                          ))}
                        </NativeSelect>
                      </label>
                    </div>
                    {translated('introduction', t('Introduction', '物种说明'))}
                    {translated('trait', t('Species trait', '物种性状'))}
                  </section>
                  <section>
                    <div className={ui.bar}>
                      <h2 className={ui.heading}>
                        <SlidersHorizontal />
                        {t('Game attributes', '游戏属性')}
                      </h2>
                      <Regenerate {...regeneration} module="scores" />
                    </div>
                    <div className={ui.tier}>
                      <output className={ui.ovr}>
                        <span>OVR</span>
                        <b>{ovr}</b>
                        <span>/ 100</span>
                      </output>
                      <label>
                        {t('Current tier', '稀有度')}
                        <NativeSelect
                          className="mt-2 w-full"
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
                        </NativeSelect>
                      </label>
                    </div>
                    {record.state !== 'draft' && (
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
                          <span>{axis}</span>
                          <span className={ui.meter} aria-hidden>
                            <i style={{ width: Math.max(0, Math.min(stats[i] ?? 0, 100)) + '%' }} />
                          </span>
                          <Input
                            aria-label={axis}
                            type="number"
                            placeholder={'1–100'}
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
            <Button type="button" variant="outline" disabled={busy} onClick={back}>
              {t('Back to list', '返回列表')}
            </Button>
            {message ??
              ((editing.saving || dirty) && (
                <small aria-live="polite" className={dirty ? ui.unsaved : undefined}>
                  {editing.saving
                    ? t('Saving…', '保存中…')
                    : invalidStats
                      ? t(
                          'Enter whole numbers from 1 to 100 under Game attributes.',
                          '请在游戏属性中填写 1 到 100 的整数。',
                        )
                      : t('Unsaved changes. Save before previewing.', '有未保存的修改，保存后可预览。')}
                </small>
              ))}
            <div className={ui.buttons}>
              {dirty && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    if (confirmDiscard(t)) editing.discardDraft()
                  }}
                >
                  {t('Discard changes', '放弃修改')}
                </Button>
              )}
              <Button
                type="button"
                disabled={busy || dirty}
                title={
                  dirty ? t('Save the draft before previewing.', '请先保存草稿再预览。') : undefined
                }
                variant={dirty ? 'outline' : 'default'}
                onClick={() => preview(tab)}
              >
                {t('Preview', '预览')}
              </Button>
              <Button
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
              >
                {t('Save draft', '保存草稿')}
              </Button>
            </div>
          </ActionBar>
        )}
      </div>
      {latest && <Conflict t={t} editing={editing} />}
    </>
  )
}
