import { ActionBar } from '../../_ui/action-bar'
import { AvailabilityAction } from './catalog-confirmation'
import { useAvailability } from './use-publication'
import { Finders, useCounts } from './finders'
import type { Editing } from './editing'
import { conflicting, reason, type Result, type Species, type Translate } from './identity'
import { RecordDetails, Status } from './source'
import css from './catalog.module.css'
import ui from './species.module.css'
import action from '@darwindex/ui/action.module.css'

const primary = `primary ${action.primary}`

export function List({
  editing,
  t,
  result,
  filter,
  setFilter,
  create,
  search,
  edit,
  view,
  busy,
}: {
  editing: Editing
  t: Translate
  result?: Result
  filter: string
  setFilter: (term: string) => void
  create: () => void
  edit: (record: Species) => void
  search: (term: string) => void
  view: (species: Species) => void
  busy: boolean
}) {
  const rows = useCounts(editing)
  const availability = useAvailability(() => search(filter))

  const clear = (
    <button className={css.secondary} disabled={busy} onClick={() => search('')}>
      {t('Clear filters', '清除筛选')}
    </button>
  )
  const ambiguous = result && conflicting(result)
  const showMatch = result?.records.some((record) => record.matchedBy)
  return (
    <>
      <div className={ui.editor}>
        <section className={css.list}>
          <form
            className={css.search}
            onSubmit={(event) => {
              event.preventDefault()
              search(filter.trim())
            }}
          >
            <input
              aria-label={t('Search catalog', '搜索物种')}
              value={filter}
              placeholder={t('Scientific name, synonym or ID', '学名、其他学名或外部编号')}
              maxLength={160}
              disabled={busy}
              onChange={(event) => setFilter(event.target.value)}
            />
            <button className={css.secondary} disabled={busy}>
              {t('Search', '搜索')}
            </button>
          </form>
          {ambiguous && (
            <div className="note warn">
              {t('Ambiguous match. Check the name and ID.', '匹配不明确。请核对学名和编号。')}
            </div>
          )}
          <div className={css.scroll}>
            <table className={css.identities}>
              <thead>
                <tr>
                  <th>{t('Scientific name', '学名')}</th>
                  <th>{t('Source ID', '外部编号')}</th>
                  <th>{t('Synonyms', '其他学名')}</th>
                  {showMatch && <th>{t('Matched by', '匹配项')}</th>}
                  <th className={css.number}>
                    <Finders t={t} />
                  </th>
                  <th className={css.number}>{t('Cards', '持有卡数')}</th>
                  <th>{t('Status', '状态')}</th>
                  <th>{t('Actions', '操作')}</th>
                </tr>
              </thead>
              <tbody>
                {result?.records.map((record) => {
                  const counts = rows?.find((row) => row.record.speciesId === record.speciesId)
                  const control = availability.catalog?.availability.find(
                    (item) => item.id === record.speciesId,
                  )
                  const fallback = record.state === 'draft' ? 0 : '-'
                  return (
                    <tr key={record.speciesId}>
                      <td>
                        <b>{record.scientificName}</b>
                      </td>
                      <td>{record.sourceIds.join(', ') || '-'}</td>
                      <td>{record.synonyms.join(', ') || '-'}</td>
                      {showMatch && <td>{reason(t, record)}</td>}
                      <td className={css.number}>{counts?.finders ?? fallback}</td>
                      <td className={css.number}>{counts?.cards ?? fallback}</td>
                      <td>
                        <Status
                          t={t}
                          record={
                            control
                              ? { ...record, state: control.paused ? 'paused' : 'published' }
                              : record
                          }
                        />
                      </td>
                      <td>
                        {!ambiguous && (
                          <div className={css.rowActions}>
                            <button disabled={busy} onClick={() => edit(record)}>
                              {t('Edit', '编辑')}
                            </button>
                            <button disabled={busy} onClick={() => view(record)}>
                              {t('View', '查看')}
                            </button>
                            {control && (
                              <button
                                className={control.paused ? css.resume : css.pause}
                                disabled={busy}
                                onClick={() => availability.select(control)}
                              >
                                {control.paused
                                  ? t('Resume collection', '恢复收集')
                                  : t('Pause collection', '暂停收集')}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {result &&
            (!result.records.length ? (
              <div className={css.empty}>
                <h2>{t('No matching species', '没有匹配的物种')}</h2>
                <p>
                  {t('Try another scientific name or clear the filters.', '请换一个学名或清除筛选。')}
                </p>
                {filter && clear}
              </div>
            ) : (
              result.status !== 'list' && <footer>{clear}</footer>
            ))}
        </section>
        <AvailabilityAction t={t} controls={availability} editing={editing} />
        <ActionBar className={`${ui.workflow} ${ui.footer}`}>
          <div className={ui.buttons}>
            <button type="button" className={primary} disabled={busy} onClick={create}>
              {t('New species', '新建物种')}
            </button>
          </div>
        </ActionBar>
      </div>
    </>
  )
}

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
