import { CatalogConfirmation } from './catalog-confirmation'
import { useRef } from 'react'
import { rarityOptions } from '@darwindex/ui/rarity'
import { Versions, Blocked, utc } from './versions'
import { Modal, primary, type Editing } from './editing'
import { Manifest } from './manifest'
import { usePublication } from './use-publication'
import type { Translate } from './identity'
import { Sections, type OpenSection } from './sections'
import css from './catalog.module.css'
import s from './publication.module.css'

type Props = {
  t: Translate
  history: boolean
  initial?: string
  recheck: () => void
  back: () => void
  repair: (term: string) => void
  openSection: OpenSection
  editing: Editing
}
export function PublishCatalog({
  t,
  history,
  initial,
  recheck,
  back,
  repair,
  openSection,
  editing,
}: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const {
    confirmation,
    availability,
    rollback,
    dismiss,
    change,
    cancel,
    screen,
    busy: pending,
    error,
    load,
    catalog,
    selected,
    choose,
    review,
    detail,
    publish,
    check,
  } = usePublication(history, initial, recheck)
  const busy = pending || editing.busy
  const drafts = catalog?.drafts ?? []
  const feedback = error ? (
    <p role="alert">{t('Unable to verify. Please retry.', '无法核对，请重试。')}</p>
  ) : busy ? (
    <p role="status">{t('Please wait…', '请稍候…')}</p>
  ) : null
  const sections = (
    <>
      <Sections
        t={t}
        current={screen.kind === 'history' ? 'history' : 'select'}
        busy={busy}
        open={(section) =>
          section === 'history' || section === 'select' ? load(section) : openSection(section)
        }
      />
      {editing.message}
    </>
  )
  if (!catalog)
    return (
      <section>
        {sections}
        {feedback}
        <button
          className={css.secondary}
          disabled={busy}
          onClick={() => load(history ? 'history' : 'select')}
        >
          {t('Retry', '重试')}
        </button>
      </section>
    )
  const impact = t(
    'Players see changes on the next Dex visit or refresh. Existing cards keep their original rarity and XP. Active scans continue.',
    '下次进入或刷新图鉴生效。已有卡片保留取得档和经验，扫描继续。',
  )
  const version = t('Version ', '版本 ')
  const list = (
    <button className={css.secondary} disabled={busy} onClick={() => load('select')}>
      {t('Select drafts', '选择草稿')}
    </button>
  )
  const table = css.list + ' ' + s.panel
  if (screen.kind === 'history' || screen.kind === 'detail')
    return (
      <>
        <Versions
          {...{
            t,
            screen,
            catalog,
            busy,
            detail,
            load,
            sections,
            feedback: confirmation ? null : feedback,
            availability,
            rollback,
          }}
        />
        {confirmation && (
          <CatalogConfirmation {...{ t, confirmation, busy, dismiss, change, publish, feedback }} />
        )}
      </>
    )
  const tiers = rarityOptions(t('en', 'zh') === 'en')
  const record = 'record' in screen ? screen.record : undefined
  if (record?.status === 'blocked' && record.target == null)
    return (
      <Blocked drafts={drafts} t={t} record={record} repair={repair} retry={list} feedback={feedback} />
    )
  const unknown = screen.kind === 'unknown'
  const confirm = screen.kind === 'confirm'
  const success = record?.status === 'published'
  const number = record ? record.base + 1 : catalog.active + 1
  const title = unknown
    ? t('Checking publication', '核对发布结果')
    : confirm
      ? t('Publish version ', '确认发布版本 ') + number + '?'
      : version + number + (success ? t(' published', ' 已发布') : t(' was not published', ' 未发布'))
  const close = () => {
    if (busy) return
    if (confirm) {
      cancel()
      requestAnimationFrame(() => trigger.current?.focus())
    } else load(success || record?.target != null ? 'history' : 'select')
  }
  return (
    <>
      <div className="row">
        <div>
          <h1>{t('Select drafts', '选择草稿')}</h1>
          <p>
            {t('Candidate version ', '候选版本 ')}
            {number} · {t('Active version ', '生效版本 ')}
            {catalog.active} · {t('Only reviewed drafts are eligible.', '仅可选择已审核的草稿。')}
          </p>
        </div>
        <div className={css.actions}>
          <button className={css.secondary} onClick={back} disabled={busy}>
            {t('Cancel', '取消')}
          </button>
          <button className={primary} ref={trigger} disabled={busy || !selected.length} onClick={review}>
            {t('Review selection', '核对清单')}
          </button>
        </div>
      </div>
      {sections}
      {screen.kind === 'select' && feedback}
      <section className={table}>
        <h2>{t('Ready for release', '可发布草稿')}</h2>
        <div className={css.scroll}>
          <table>
            <thead>
              <tr>
                <th>{t('Include', '选择')}</th>
                <th>{t('Species', '物种')}</th>
                <th>{t('Stable ID', '物种编号')}</th>
                <th>{t('Changes', '变更')}</th>
                <th>EN + ZH</th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((row) => (
                <tr key={row.id}>
                  <td>
                    <label className={css.plainToggle}>
                      <input
                        type="checkbox"
                        aria-label={row.scientific}
                        disabled={busy}
                        checked={selected.includes(row.id)}
                        onChange={(e) =>
                          choose(
                            e.target.checked
                              ? [...selected, row.id]
                              : selected.filter((x) => x !== row.id),
                          )
                        }
                      />
                    </label>
                  </td>
                  <td>{t(row.name.en, row.name.zh)}</td>
                  <td>{row.id}</td>
                  <td>
                    {!row.prior
                      ? t('New species', '新增物种')
                      : row.prior !== row.rarity
                        ? tiers[row.prior] + t(' to ', ' 调整为 ') + tiers[row.rarity]
                        : t('Profile', '资料')}
                  </td>
                  <td>
                    <span className={css.published}>{t('Ready', '已核准')}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!drafts.length && <p className="note">{t('No reviewed changes.', '暂无已核准的变更。')}</p>}
        <footer className="row">
          <button
            className={css.choice}
            disabled={busy || !drafts.length}
            onClick={() => choose(selected.length === drafts.length ? [] : drafts.map((d) => d.id))}
          >
            {selected.length && selected.length === drafts.length
              ? t('Clear all', '清除选择')
              : t('Select all', '全选')}
          </button>
          <strong>
            {selected.length}
            {t(' species selected', ' 个已选物种')}
          </strong>
        </footer>
      </section>
      <div className={css.columns}>
        <section>
          <h2>{t('Validation', '校验')}</h2>
          <div className="note">
            {t(
              'Choose one species or several. Verify all selected sources, translations, scores, artwork and mappings again before release.',
              '单选或多选，发布前重新核对出处、翻译、数值、素材与映射。',
            )}
          </div>
        </section>
        <section>
          <h2>{t('Player impact', '玩家影响')}</h2>
          {impact}
        </section>
      </div>
      {(record || unknown) && (
        <Modal key={screen.kind} title={title} close={unknown ? back : close}>
          {unknown ? (
            <div className="note warn">
              {t(
                'The result is unknown. Check the original request before trying again.',
                '结果未知，请先核对原请求。',
              )}
              <small>{screen.id}</small>
            </div>
          ) : success ? (
            <p role="status" className={s.success + ' note'}>
              {t(
                'Both languages are live. Players see the changes on their next Dex visit or refresh.',
                '两种语言已生效，下次进入或刷新图鉴可见。',
              )}
            </p>
          ) : (
            !confirm && (
              <p role="alert" className={s.failure + ' note'}>
                {record?.target != null
                  ? t(
                      'Rollback failed. Check the live version and preview again.',
                      '回滚未生效，请核对当前版本并重新预览。',
                    )
                  : t(
                      'Publication failed. No changes went live. All drafts are saved.',
                      '发布失败，整版未变，草稿已保留。',
                    )}
              </p>
            )
          )}
          {record && (
            <>
              <div className={css.lines}>
                <div className={s.line}>
                  {t('Candidate', '候选清单')}
                  <span>
                    {record.manifest?.length} {t('species · Both languages', '个物种 · 双语')}
                  </span>
                </div>
                {confirm && (
                  <div>
                    {t('Validation', '校验')}
                    <span className={css.published}>{t('All checks passed', '全部通过')}</span>
                  </div>
                )}
                {success && (
                  <div className={s.line}>
                    {t('Activity log', '操作日志')}
                    <span>
                      {record.publisher} · {utc(record.at)} UTC
                    </span>
                  </div>
                )}
              </div>
              {(confirm || success) && <Manifest t={t} record={record} />}
              {confirm && (
                <>
                  <p className="note">{impact}</p>
                  <small>
                    {t(
                      'Updated text and scores also apply to existing cards. If publication fails the previous version stays active.',
                      '旧卡同步文案与属性。发布失败时沿用原版。',
                    )}
                  </small>
                </>
              )}
              {!confirm && !unknown && (
                <small>
                  {t('Previous version ', '上一版 ')}
                  {record.base} · {t('Active version ', '生效版本 ')}
                  {record.active}
                </small>
              )}
            </>
          )}
          {feedback}
          <div className={css.actions}>
            <button
              className={css.secondary}
              disabled={busy}
              data-cancel
              onClick={unknown ? back : close}
            >
              {confirm
                ? t('Cancel', '取消')
                : success || unknown || record?.target != null
                  ? t('Close', '关闭')
                  : t('Back to candidate', '返回候选清单')}
            </button>
            {unknown && (
              <button className={primary} disabled={busy} onClick={() => check(screen.id)}>
                {t('Check request', '核对原请求')}
              </button>
            )}
            {confirm && (
              <button className={primary} disabled={busy} onClick={() => publish(screen.record)}>
                {t('Publish version ', '发布版本 ')}
                {number}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
