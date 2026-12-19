import type { Draft, Form, Species, Translate } from './identity'
import { providers, reason } from './identity'
import css from './catalog.module.css'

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
  function field(key: keyof typeof fields) {
    const type = key === 'date' ? 'date' : key === 'url' ? 'url' : 'text'
    const id = key === 'externalId'
    return (
      <label key={key}>
        {fields[key]}
        <input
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
      className={css.columns}
      id="source"
      onSubmit={(e) => {
        e.preventDefault()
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
      <section>
        <h2>{t('Identity', '物种身份')}</h2>
        <strong>{query}</strong>
        <label>
          {t('Scientific name', '学名')}
          <input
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
          <input
            value={synonyms}
            disabled={busy}
            onChange={(event) => change({ ...form, synonyms: event.target.value })}
          />
        </label>
        <small>{t('Separate synonyms with commas.', '多个学名用 , 分开。')}</small>
        <label>
          {t('Provider', '资料提供方')}
          <select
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
          </select>
        </label>
        {field('url')}
        <small>
          {t('Use an HTTPS link from ', '请使用以下网站的 HTTPS 链接 ')}
          {domain}
        </small>
        {field('externalId')}
        {field('version')}
      </section>
      <section>
        <h2>{t('Attribution', '作者信息')}</h2>
        {field('date')}
        {field('license')}
        {field('attribution')}
        {field('processing')}
        <div className="note warn">
          {t(
            'Verify the match and license before saving. This draft stays out of the live catalog.',
            '保存前请核对学名和许可。草稿不会发布。',
          )}
        </div>
      </section>
    </form>
  )
}

export function Status({ t, record }: { t: Translate; record: Species }) {
  return (
    <span className={css[record.state]}>
      {
        {
          draft: t('Draft', '草稿'),
          published: t('Published', '已发布'),
          paused: t('Paused', '已暂停'),
        }[record.state]
      }
    </span>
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
        <b>{record.sourceIds.join(', ') || '-'}</b>
      </div>
      <div>
        {t('Synonyms', '其他学名')}
        <b>{record.synonyms.join(', ') || '-'}</b>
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
