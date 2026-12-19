import { RarityReview, Finders, useRarity } from './rarity-review'
import type { Editing } from './editing'
import { conflicting, reason, type Result, type Species, type Translate } from './identity'
import { RecordDetails, Status } from './source'
import css from './catalog.module.css'
import action from '@darwindex/ui/action.module.css'

const primary = `primary ${action.primary}`

export function List({
  reviewing,
  toggle,
  editing,
  preview,
  t,
  result,
  filter,
  setFilter,
  search,
  edit,
  release,
  categories,
  batches,
  view,
  busy,
}: {
  reviewing: boolean
  toggle: () => void
  editing: Editing
  preview: (record: Species) => void
  t: Translate
  result?: Result
  filter: string
  setFilter: (term: string) => void
  edit: (record: Species) => void
  release: (history: boolean) => void
  batches: () => void
  categories: () => void
  search: (term: string) => void
  view: (species: Species) => void
  busy: boolean
}) {
  const { rows, refresh } = useRarity(editing, reviewing)
  const clear = (
    <button className={css.secondary} disabled={busy} onClick={() => search('')}>
      {t('Clear filters', '清除筛选')}
    </button>
  )
  const ambiguous = result && conflicting(result)
  return (
    <>
      <div className={css.path}>
        <button aria-pressed={!reviewing} disabled={busy} onClick={reviewing ? toggle : refresh}>
          {t('Catalog', '图鉴')}
        </button>
        <button onClick={categories} disabled={busy}>
          {t('Categories', '分类')}
        </button>
        <button disabled={busy} onClick={() => batches()}>
          {t('Batches', '批次')}
        </button>
        <button disabled={busy} onClick={() => release(true)}>
          {t('Versions', '版本')}
        </button>
        <button disabled={busy} aria-pressed={reviewing} onClick={reviewing ? refresh : toggle}>
          {t('Rarity review', '调档复核')}
        </button>
        <button disabled={busy} onClick={() => release(false)}>
          {t('Select drafts', '选择草稿')}
        </button>
      </div>
      {reviewing ? (
        <RarityReview t={t} rows={rows} refresh={refresh} editing={editing} preview={preview} />
      ) : (
        <section className={css.list}>
          <form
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
                  <th>{t('Species', '物种')}</th>
                  <th>{t('Source ID', '外部编号')}</th>
                  <th>{t('Synonyms', '其他学名')}</th>
                  <th>{t('Matched by', '匹配项')}</th>
                  <th className={css.number}>
                    <Finders t={t} />
                  </th>
                  <th className={css.number}>{t('Cards', '持有卡数')}</th>
                  <th>{t('Status', '状态')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {result?.records.map((record) => {
                  const counts = rows?.find((row) => row.record.speciesId === record.speciesId)
                  const fallback = record.state === 'draft' ? 0 : '-'
                  return (
                    <tr key={record.speciesId}>
                      <td>
                        <b>{record.scientificName}</b>
                        <small>{record.speciesId}</small>
                      </td>
                      <td>{record.sourceIds.join(', ') || '-'}</td>
                      <td>{record.synonyms.join(', ') || '-'}</td>
                      <td>{reason(t, record)}</td>
                      <td className={css.number}>{counts?.finders ?? fallback}</td>
                      <td className={css.number}>{counts?.cards ?? fallback}</td>
                      <td>
                        <Status t={t} record={record} />
                      </td>
                      <td>
                        {!ambiguous && (
                          <>
                            <button disabled={busy} onClick={() => edit(record)}>
                              {t('Edit', '编辑')}
                            </button>{' '}
                            <button disabled={busy} onClick={() => view(record)}>
                              {t('View', '查看')}
                            </button>
                          </>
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
      )}
    </>
  )
}

export function Find({
  t,
  query,
  setQuery,
  find,
  busy,
}: {
  t: Translate
  query: string
  setQuery: (value: string) => void
  find: () => void
  busy: boolean
}) {
  return (
    <div className={css.columns}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          find()
        }}
      >
        <section>
          <h2>{t('Find a species', '查找物种')}</h2>
          <label>
            {t('Scientific name or source ID', '学名或外部编号')}
            <input
              required
              maxLength={160}
              autoComplete="off"
              placeholder="e.g. Felis catus"
              value={query}
              disabled={busy}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <small>
            {t(
              'Search by a scientific name, synonym or source ID such as gbif:123.',
              '可输入学名、其他学名或外部编号，如 gbif:123。',
            )}
          </small>
          <button className={primary} disabled={busy || !query.trim()}>
            {t('Find species', '查找物种')}
          </button>
        </section>
      </form>
      <section>
        <h2>{t('Source checks', '核对出处')}</h2>
        <div className={css.lines}>
          <div>
            {t('Catalog', '图鉴')}
            <b>{t('Drafts, published and paused species', '草稿、已发布和已暂停的物种')}</b>
          </div>
          <div>
            {t('Name lookup', '学名检索')}
            <b>GBIF</b>
          </div>
          <div>
            {t('Manual entry', '手动录入')}
            <b>iNaturalist · GBIF · Catalogue of Life</b>
          </div>
        </div>
        <div className="note">
          {t('Creating a draft never changes the live catalog.', '创建草稿不会更改已发布的图鉴。')}
        </div>
      </section>
    </div>
  )
}

export function Match({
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
    if (candidate) return t('Exact match', '完全匹配')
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
    <div className={css.columns}>
      <div className={css.stack}>
        <section>
          <h2>{candidate ? t('Taxonomic match', '分类匹配') : t('Search result', '搜索结果')}</h2>
          <div className={candidate ? `${css.plate} ${css.exact}` : css.plate}>
            <strong>{query}</strong>
            <span>{message()}</span>
          </div>
          {records.map((record) => (
            <RecordDetails key={record.speciesId} t={t} record={record} />
          ))}
          {candidate && (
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
        </section>
        <div className="note warn">
          {t('No draft created. Existing records are unchanged.', '未创建草稿。已有记录未变更。')}
        </div>
      </div>
      <section>
        <h2>{t('What to check', '核对要点')}</h2>
        <div className={css.lines}>
          <div>
            {t('Existing species', '已有物种')}
            <b>{t('Open the existing record', '查看已有记录')}</b>
          </div>
          <div>
            {t('More than one match', '多个匹配')}
            <b>{t('Verify the taxon and aliases', '核对分类和其他学名')}</b>
          </div>
          <div>
            {t('No reliable match', '无可靠匹配')}
            <b>{t('Correct the name or add a source', '更正学名或补录出处')}</b>
          </div>
        </div>
        <p>{t('Never infer a match from a common name alone.', '请勿只用常用名确认物种。')}</p>
      </section>
    </div>
  )
}
