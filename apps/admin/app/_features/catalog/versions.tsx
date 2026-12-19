import { Manifest } from './manifest'
import type { Translate } from './identity'
import type { Publication, Releases, usePublication } from './use-publication'
import css from './catalog.module.css'
import s from './publication.module.css'

type HistoryProps = Pick<ReturnType<typeof usePublication>, 'screen' | 'detail' | 'load' | 'busy'> & {
  t: Translate
  catalog: NonNullable<ReturnType<typeof usePublication>['catalog']>
  back: () => void
  list: React.ReactNode
  feedback: React.ReactNode
  impact: string
}
export function Versions({
  t,
  screen,
  catalog,
  busy,
  detail,
  back,
  load,
  list,
  feedback,
  impact,
}: HistoryProps) {
  const version = t('Version ', '版本 ')
  const table = css.list + ' ' + s.panel
  if (screen.kind === 'history')
    return (
      <>
        <div className="row">
          <h1>{t('Versions & Availability', '版本与开放状态')}</h1>
          {list}
        </div>
        <div className={css.path}>
          <button onClick={back}>{t('Catalog', '图鉴')}</button>
          <b>{t('Versions', '版本')}</b>
        </div>
        {feedback}
        <section className={table}>
          <div className={css.scroll}>
            <table>
              <thead>
                <tr>
                  <th>{t('Version', '版本')}</th>
                  <th>{t('Published · UTC', '发布时间 · UTC')}</th>
                  <th>{t('Administrator', '管理员')}</th>
                  <th>{t('Changes', '变更')}</th>
                  <th>{t('Status', '状态')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {catalog.history.map((row) => (
                  <tr key={row.id}>
                    <td>{row.version}</td>
                    <td>{utc(row.at)}</td>
                    <td>{row.publisher}</td>
                    <td>{row.count}</td>
                    <td>
                      {row.version === catalog.active
                        ? t('Published', '已发布')
                        : t('Archived', '历史版本')}
                    </td>
                    <td>
                      <button className={css.secondary} disabled={busy} onClick={() => detail(row.id)}>
                        {t('View version', '查看版本')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!catalog.history.length && <footer>{t('No releases yet.', '暂无发布记录。')}</footer>}
        </section>
        <p className="note">{impact}</p>
      </>
    )
  if (screen.kind === 'detail') {
    const { record } = screen
    return (
      <>
        <div className="row">
          <div>
            <h1>{t('Version details', '版本详情')}</h1>
            {version}
            {record.base + 1} · {utc(record.at)} UTC · {record.publisher}
          </div>
          <button className={css.secondary} onClick={() => load('history')} disabled={busy}>
            {t('Back', '返回')}
          </button>
        </div>
        {feedback}
        <section>
          <h2>
            {version}
            {record.base + 1}
            {t(' compared with ', ' 对比 ')}
            {record.base}
          </h2>
          <Manifest record={record} t={t} detailed />
        </section>
        <div className={css.columns}>
          <section>
            <h2>{t('Release history', '发布历史')}</h2>
            <div className={css.lines}>
              {catalog.history.map((row) => (
                <div key={row.id}>
                  <button className={s.history} disabled={busy} onClick={() => detail(row.id)}>
                    {version}
                    {row.version}
                  </button>
                  <span>
                    {row.count} {t('changes', '项变更')}
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2>{t('Player impact', '玩家影响')}</h2>
            <p className="note">{impact}</p>
          </section>
        </div>
      </>
    )
  }
}
export function utc(at: string | null) {
  return at ? new Date(at).toISOString().slice(0, 16).replace('T', ' ') : ''
}

export function Blocked({
  drafts,
  t,
  record,
  retry,
  feedback,
  repair,
}: {
  t: Translate
  drafts: Releases['drafts']
  repair: (term: string) => void
  record: Publication
  retry: React.ReactNode
  feedback: React.ReactNode
}) {
  const reasons = {
    base: t('Active version changed. Review again.', '生效版本已变更，请重新核对。'),
    review: t('Draft, artwork or approval changed.', '草稿、素材或审核结果已变更。'),
    category: t('Inactive category', '分类已停用'),
    source: t('Verify source', '核对出处'),
    mapping: t('Conflicting mapping', '映射冲突'),
    correction: t('Correct and retest', '修正并复验'),
    reused: t('Replace samples', '更换样本'),
    language: t('Missing translation', '缺少翻译'),
    glyphs: t('Missing glyphs', '缺字'),
    profile: t('Incomplete profile', '资料不全'),
    artwork: t('Missing artwork', '缺少素材'),
    rights: t('Check rights', '核对授权'),
    range: t('Repair map', '修正地图'),
  }
  const count = record.selection.length
  const blocked = record.blockers.some((x) => !x.id)
    ? count
    : new Set(record.blockers.map((x) => x.id)).size
  return (
    <>
      <div className="row">
        <h1>{t('Publication Blocked', '发布受阻')}</h1>
        <div className={css.actions}>
          {retry}
          <button className={css.secondary} disabled>
            {t('Publish version ', '发布版本 ')}
            {record.base + 1}
          </button>
        </div>
      </div>
      {feedback}
      <p role="alert" className={s.failure + ' note'}>
        {t('No changes were released. Active version ', '本次修改均未生效。当前版本 ')}
        {record.active}
      </p>
      <div className={s.counts}>
        {[
          t('Selected', '已选'),
          t('Ready', '可发布'),
          t('Blocked', '受阻'),
          t('Live version', '生效版本'),
        ].map((label, i) => (
          <section key={label}>
            <h2>{label}</h2>
            <strong>{[count, count - blocked, blocked, record.active][i]}</strong>
          </section>
        ))}
      </div>
      <section className={css.list + ' ' + s.panel}>
        <h2>{t('Required corrections', '需要修正')}</h2>
        <div className={css.scroll}>
          <table>
            <thead>
              <tr>
                <th>{t('Species', '物种')}</th>
                <th>{t('Check', '校验')}</th>
                <th>{t('Finding', '问题')}</th>
                <th>{t('Next action', '下一步')}</th>
              </tr>
            </thead>
            <tbody>
              {record.blockers.map(({ id, reason }) => {
                const item = record.manifest?.find((row) => row.id === id)?.after
                const draft = drafts.find((row) => row.id === id)
                const scientific = item?.scientific_name ?? draft?.scientific
                return (
                  <tr key={id + reason}>
                    <td>
                      {item
                        ? t(item.en, item.zh)
                        : draft
                          ? t(draft.name.en, draft.name.zh)
                          : id || t('Catalog', '图鉴')}
                      <small>{scientific}</small>
                    </td>
                    <td>
                      <span className={s.reason}>{reason}</span>
                    </td>
                    <td>{reasons[reason]}</td>
                    <td>
                      {scientific && (
                        <button onClick={() => repair(scientific)}>
                          {t('Review draft', '核对草稿')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="note">
        {t(
          'Correct the drafts, then validate the entire candidate again.',
          '修正草稿后请重新校验整版。',
        )}
      </div>
    </>
  )
}
