import { missingValue } from '../../_lib/display'
import { Badge } from '../../_ui/base/badge'
import { NativeSelect } from '../../_ui/base/native-select'
import { Input } from '../../_ui/base/input'
import { Button } from '../../_ui/base/button'
import { ActionBar } from '../../_ui/action-bar'
import type { Draft, Form, Species, Translate } from './identity'
import { providers, reason } from './identity'
import css from './catalog.module.css'
import ui from './species.module.css'

export function labels(t: Translate) {
  return {
    url: t('Original URL', '原始网址'),
    externalId: t('External taxon ID', '外部物种编号'),
    version: t('Source version', '资料版本'),
    date: t('Retrieved · UTC', '获取日期 · UTC'),
    license: t('License', '许可'),
    attribution: t('Attribution', '作者信息与要求'),
    processing: t('Processing', '处理说明'),
  }
}

export function SourceForm({
  back,
  t,
  query,
  form,
  change,
  save,
  busy,
  candidate,
}: {
  t: Translate
  query: string
  form: Form
  change: (value: Form) => void
  back?: () => void
  save: (draft: Draft) => void
  busy: boolean
  candidate: boolean
}) {
  const { source, scientificName, synonyms } = form
  const fields = labels(t)
  const domain = { gbif: 'gbif.org', inat: 'inaturalist.org', col: 'catalogueoflife.org' }[
    source.provider
  ]
  const byId = query.includes(':')
  const missing = [
    [t('Scientific name', '学名'), scientificName],
    ...Object.entries(fields).map(([key, label]) => [label, source[key as keyof typeof fields]]),
  ].filter(([, value]) => !value?.trim())
  function field(key: keyof typeof fields) {
    const type = key === 'date' ? 'date' : key === 'url' ? 'url' : 'text'
    const id = key === 'externalId'
    return (
      <label key={key}>
        {fields[key]}
        <Input
          required
          type={type}
          maxLength={id ? 64 : type === 'url' ? 1024 : 500}
          readOnly={id && (byId || candidate)}
          pattern={
            id
              ? source.provider === 'col'
                ? '[a-zA-Z0-9\\-]+'
                : '[1-9][0-9]*'
              : type === 'url'
                ? 'https://.+'
                : undefined
          }
          value={source[key]}
          disabled={busy}
          onChange={(event) => change({ ...form, source: { ...source, [key]: event.target.value } })}
        />
      </label>
    )
  }
  return (
    <form
      className={css.stack}
      id="source"
      onSubmit={(e) => {
        e.preventDefault()
        if (back && missing.length) return
        save({
          scientificName,
          source,
          synonyms: synonyms
            .split(/[,，]/)
            .map((name) => name.trim())
            .filter(Boolean),
        })
      }}
    >
      <div className={css.columns}>
        <section>
          <h2>{t('Identity', '物种身份')}</h2>
          <label>
            {t('Scientific name', '学名')}
            <Input
              required
              readOnly={!byId || candidate}
              value={scientificName}
              maxLength={160}
              disabled={busy}
              onChange={(event) => change({ ...form, scientificName: event.target.value })}
            />
          </label>
          <label>
            {t('Synonyms', '其他学名')}
            <Input
              value={synonyms}
              disabled={busy}
              onChange={(event) => change({ ...form, synonyms: event.target.value })}
            />
          </label>
          <small>{t('Optional. Separate synonyms with commas.', '选填，多个学名用逗号分开。')}</small>
          <label>
            {t('Provider', '资料提供方')}
            <NativeSelect
              className="w-full"
              value={source.provider}
              disabled={busy || byId || candidate}
              onChange={(event) => {
                const provider = event.target.value as Draft['source']['provider']
                change({ ...form, source: { ...source, provider } })
              }}
            >
              {Object.entries(providers).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </label>
          {field('url')}
          <small>
            {t('Use an HTTPS link from ', '请使用以下网站的 HTTPS 链接 ')}
            {domain}
          </small>
          {field('externalId')}
        </section>
        <section>
          <h2>{t('Source & licensing', '出处与许可')}</h2>
          {field('version')}
          {field('date')}
          {field('license')}
          {field('attribution')}
          {field('processing')}
          <small>
            {t(
              'Verify the match and license before saving. This draft stays out of the live catalog.',
              '保存前请核对学名和许可。草稿不会发布。',
            )}
          </small>
        </section>
      </div>
      {back && (
        <ActionBar className={ui.footer}>
          <small aria-live="polite">
            {missing.length
              ? t(
                  `${missing.length} required fields left. Next: ${missing[0]![0]}`,
                  `还需填写 ${missing.length} 项，请先填写「${missing[0]![0]}」。`,
                )
              : t(
                  'Next, complete the field guide and game attributes.',
                  '创建后将进入编辑页，继续填写图鉴资料和游戏属性。',
                )}
          </small>
          <div className={ui.buttons}>
            <Button type="button" variant="outline" disabled={busy} onClick={back}>
              {t('Back', '返回')}
            </Button>
            <Button type="submit" disabled={busy || missing.length > 0}>
              {t('Create and edit draft', '创建并编辑草稿')}
            </Button>
          </div>
        </ActionBar>
      )}
    </form>
  )
}

export function Status({ t, record }: { t: Translate; record: Species }) {
  return (
    <Badge
      variant={
        record.state === 'published' ? 'success' : record.state === 'paused' ? 'outline' : 'secondary'
      }
    >
      {
        {
          draft: t('Draft', '草稿'),
          published: t('Published', '已发布'),
          paused: t('Paused', '已暂停'),
        }[record.state]
      }
    </Badge>
  )
}

export function RecordDetails({ t, record }: { t: Translate; record: Species }) {
  return (
    <div className={css.lines}>
      <div>
        {t('Scientific name', '学名')}
        <b>{record.scientificName}</b>
      </div>
      <div>
        {t('Catalog record', '物种编号')}
        <b>{record.speciesId}</b>
      </div>
      <div>
        {t('Source ID', '外部编号')}
        <b>{record.sourceIds.join(', ') || missingValue}</b>
      </div>
      <div>
        {t('Synonyms', '其他学名')}
        <b>{record.synonyms.join(', ') || missingValue}</b>
      </div>
      {record.matchedBy && (
        <div>
          {t('Matched by', '匹配项')}
          <b>{reason(t, record)}</b>
        </div>
      )}
      <div>
        {t('Availability', '状态')}
        <Status t={t} record={record} />
      </div>
    </div>
  )
}

export function Sources({ t, record }: { t: Translate; record: Species }) {
  const { source } = record
  return (
    <div className={css.columns}>
      <section>
        <h2>{t('Taxonomy', '分类')}</h2>
        <RecordDetails t={t} record={record} />
      </section>
      <section>
        <h2>{t('Source record', '出处')}</h2>
        {source ? (
          <div className={css.lines}>
            <div>
              {t('Provider', '资料提供方')}
              <b>{providers[source.provider]}</b>
            </div>
            {Object.entries(labels(t)).map(([key, label]) => (
              <div key={key}>
                {label}
                <b>
                  {key === 'url' ? (
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.url}
                    </a>
                  ) : (
                    source[key as keyof typeof source]
                  )}
                </b>
              </div>
            ))}
          </div>
        ) : (
          <p>{t('No source details recorded.', '暂无详细资料。')}</p>
        )}
      </section>
    </div>
  )
}
