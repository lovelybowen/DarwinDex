import { conflicting, type Result, type Species, type Translate } from './identity'
import { RecordDetails } from './source'
import css from './catalog.module.css'
import ui from './species.module.css'
import action from '@darwindex/ui/action.module.css'

const primary = `primary ${action.primary}`

export function Find({
  back,
  t,
  query,
  setQuery,
  find,
  busy,
}: {
  t: Translate
  query: string
  setQuery: (value: string) => void
  back: () => void
  find: () => void
  busy: boolean
}) {
  return (
    <form
      className={ui.lookup}
      onSubmit={(event) => {
        event.preventDefault()
        find()
      }}
    >
      <section>
        <h2>{t('Check for an existing species', '先查找已有物种')}</h2>
        <p>
          {t(
            'Search drafts, published and paused species before creating a record.',
            '先在草稿、已发布和已暂停的物种中查重。若没有匹配，再填写出处创建草稿。',
          )}
        </p>
        <label>
          {t('Scientific name or source ID', '学名或外部编号')}
          <input
            required
            maxLength={160}
            autoComplete="off"
            placeholder={t('e.g. Felis catus or gbif:123', '例如 Felis catus 或 gbif:123')}
            value={query}
            disabled={busy}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <small>
          {t(
            'Synonyms are accepted. Use gbif:, inat: or col: before an external ID.',
            '也可输入其他学名。外部编号需加 gbif:、inat: 或 col: 前缀。',
          )}
        </small>
        <div className={ui.buttons}>
          <button type="button" className={css.secondary} disabled={busy} onClick={back}>
            {t('Cancel', '取消')}
          </button>
          <button
            className={primary}
            disabled={busy || !query.trim()}
            title={
              !query.trim()
                ? t('Enter a scientific name or source ID.', '请输入学名或外部编号。')
                : undefined
            }
          >
            {t('Find species', '查找物种')}
          </button>
        </div>
      </section>
    </form>
  )
}

export function Match({
  back,
  t,
  result,
  query,
  view,
  enter,
}: {
  t: Translate
  result: Result
  query: string
  view: (record: Species) => void
  back?: () => void
  enter?: () => void
}) {
  const { candidate, records, lookup, status } = result
  const conflict = conflicting(result)
  const existing = status === 'existing' && !conflict && records[0]
  function message() {
    if (lookup === 'invalid')
      return t(
        'Check the scientific name or enter a source ID such as gbif:123.',
        '请核对学名或输入外部编号，如 gbif:123。',
      )
    if (conflict)
      return t('Ambiguous match. Check the name and ID.', '匹配不明确。请核对学名和外部编号。')
    if (existing) return t('This species already exists in the catalog.', '图鉴已有该物种。')
    if (candidate)
      return t(
        'Exact match. Check the source before creating a draft.',
        '已找到匹配，请核对学名和出处后建稿。',
      )
    if (lookup === 'unavailable')
      return t(
        'GBIF is unavailable. Go back to retry or enter a verified source.',
        'GBIF 暂不可用。请返回重试或手动录入已核实的资料。',
      )
    return t(
      'No reliable match. Check the name or add a source.',
      '没有可靠匹配。请核对学名或补录出处。',
    )
  }
  return (
    <div className={back ? ui.lookup : css.stack}>
      <section>
        <h2>{candidate ? t('Confirm species', '确认物种') : t('Check the match', '核对匹配')}</h2>
        <div className={candidate ? `${css.plate} ${css.exact}` : css.plate}>
          <strong>{query}</strong>
          <span>{message()}</span>
        </div>
        {records.map((record) => (
          <RecordDetails key={record.speciesId} t={t} record={record} />
        ))}
        {candidate && !conflict && !existing && (
          <div className={css.lines}>
            <div>
              {t('Scientific name', '学名')}
              <b>{candidate.scientificName}</b>
            </div>
            <div>
              {t('Source ID', '外部编号')}
              <b>
                <a href={candidate.url} target="_blank" rel="noreferrer">
                  {candidate.sourceId}
                </a>
              </b>
            </div>
            <div>
              {t('Synonyms', '其他学名')}
              <b>{candidate.synonyms.join(', ') || '-'}</b>
            </div>
            <div>
              {t('Catalog check', '图鉴查重')}
              <b>{t('No duplicates', '无重复')}</b>
            </div>
          </div>
        )}
        <small>
          {t('No draft created. Existing records are unchanged.', '尚未创建草稿，已有记录未变更。')}
        </small>
        <div className={ui.buttons}>
          {back && (
            <button
              className={conflict || lookup === 'invalid' ? primary : css.secondary}
              onClick={back}
            >
              {t('Back', '返回')}
            </button>
          )}
          {existing && (
            <button className={primary} onClick={() => view(existing)}>
              {t('Open existing record', '查看已有记录')}
            </button>
          )}
          {enter && !conflict && lookup !== 'invalid' && status === 'missing' && (
            <button className={primary} onClick={enter}>
              {candidate ? t('Inspect source records', '核对出处') : t('Enter manually', '手动录入')}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
