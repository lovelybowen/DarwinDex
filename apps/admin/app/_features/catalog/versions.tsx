import { Manifest } from './manifest'
import type { Translate } from './identity'
import type { Publication, Releases, usePublication } from './use-publication'
import css from './catalog.module.css'
import s from './publication.module.css'

type HistoryProps = Pick<
  ReturnType<typeof usePublication>,
  'screen' | 'detail' | 'load' | 'busy' | 'availability' | 'rollback'
> & {
  t: Translate
  catalog: NonNullable<ReturnType<typeof usePublication>['catalog']>
  back: () => void
  list: React.ReactNode
  feedback: React.ReactNode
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
  availability,
  rollback,
}: HistoryProps) {
  const version = t('Version ', '版本 ')
  const table = css.list + ' ' + s.panel
  const rollBackButton = (target: number) =>
    target > 0 && (
      <button className={s.danger} disabled={busy} onClick={(e) => rollback(target, e.currentTarget)}>
        {t('Roll back to ', '回滚到 ')}
        {target}
      </button>
    )
  if (screen.kind === 'history')
    return (
      <>
        <div className="row">
          <div>
            <h1>{t('Versions & Availability', '版本与开放状态')}</h1>
            {t(
              'Manage published releases and individual collection status.',
              '管理已发布版本与单个物种的收集状态。',
            )}
          </div>
          {list}
        </div>
        <div className={css.path}>
          <button onClick={back}>{t('Catalog', '图鉴')}</button>
          <b>{t('Versions', '版本')}</b>
        </div>
        {feedback}
        <section className={table}>
          <div className={css.scroll}>
            <table className={css.versions}>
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
                    <td>
                      {row.version}
                      {row.target != null && (
                        <small>
                          {t('Rollback to ', '回滚到 ')}
                          {row.target}
                        </small>
                      )}
                    </td>
                    <td>{utc(row.at)}</td>
                    <td>{row.publisher}</td>
                    <td>
                      {row.count} {t('species', '种')}
                    </td>
                    <td>
                      <span className={row.version === catalog.active ? css.published : s.archived}>
                        {row.version === catalog.active
                          ? t('Published', '已发布')
                          : row.version === catalog.active - 1
                            ? t('Previous', '上一版')
                            : t('Archived', '历史版本')}
                      </span>
                    </td>
                    <td>
                      {row.version === catalog.active - 1 ? (
                        <button
                          className={s.danger}
                          disabled={busy}
                          onClick={(e) => rollback(row.version, e.currentTarget)}
                        >
                          {t('Roll back', '回滚')}
                        </button>
                      ) : (
                        <button className={css.secondary} disabled={busy} onClick={() => detail(row.id)}>
                          {t('View version', '查看版本')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer>
            {catalog.history.length
              ? t('Total versions · ', '版本总数 · ') + catalog.history.length
              : t('No releases yet.', '暂无发布记录。')}
          </footer>
        </section>
        <section>
          <h2>{t('Species availability', '物种开放状态')}</h2>
          <div className={css.lines}>
            {catalog.availability.map((row) => (
              <div key={row.id} className={s.availability}>
                <span>
                  {t(row.en, row.zh)} · {row.id}
                </span>
                <button
                  disabled={busy}
                  className={row.paused ? css.secondary : s.danger}
                  onClick={() => availability(row)}
                >
                  {row.paused ? t('Resume collection', '恢复收集') : t('Pause collection', '暂停收集')}
                </button>
              </div>
            ))}
          </div>
        </section>
        <div className="note">
          {t(
            'Existing collections remain. Ready cards can still be saved. Scans that cannot generate a card due to a pause are refunded.',
            '保留旧收藏，已成卡仍可入鉴。因暂停未成卡的扫描返还一次。',
          )}
        </div>
      </>
    )
  if (screen.kind === 'detail') {
    const { record } = screen
    const current = record.base + 1 === catalog.active
    const target = current ? record.base : record.base + 1
    const comparison =
      current && target > 0
        ? {
            ...record,
            target,
            manifest:
              record.manifest?.map(({ id, before, after }) => ({
                id,
                before: after,
                after: before?.collecting ? before : after && { ...after, collecting: false },
              })) ?? null,
          }
        : record
    return (
      <>
        <div className="row">
          <div>
            <h1>{t('Version details', '版本详情')}</h1>
            {version}
            {record.base + 1} · {utc(record.at)} UTC · {record.publisher}
          </div>
          <div className={css.actions}>
            <button className={css.secondary} onClick={() => load('history')} disabled={busy}>
              {t('Back', '返回')}
            </button>
            {rollBackButton(target)}
          </div>
        </div>
        {feedback}
        <section>
          <h2>
            {version}
            {record.base + 1}
            {t(' compared with ', ' 对比 ')}
            {record.base}
          </h2>
          <Manifest record={comparison} t={t} detailed rollback={comparison !== record} />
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
                  <b>
                    {row.count} {t('changes', '项变更')} ·{' '}
                    {row.version === catalog.active
                      ? t('Current', '当前')
                      : row.version === catalog.active - 1
                        ? t('Previous', '上一版')
                        : t('Archived', '历史版本')}
                  </b>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2>{t('Before you roll back', '回滚须知')}</h2>
            <div className="note warn">
              {t(
                'Review every change. Ready cards remain available. Earlier failed scans are not backfilled.',
                '核对所有变更。已成卡保留，历史未成卡不补发。',
              )}
            </div>
            <small>
              {t(
                'Pauses stay in effect. Cards keep their rarity and XP. Scans blocked by a withdrawal receive a credit.',
                '暂停仍生效，卡片保留取得档与经验。因撤下未成卡的扫描返还一次。',
              )}
            </small>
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
