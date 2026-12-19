import { useEffect, useState } from 'react'
import type { components, paths } from '@darwindex/contracts/admin'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { stamp } from '../../_lib/stamp'
import { api } from '../auth'
import { actions, Context } from './details'
import ui from '../../_ui/workspace.module.css'
import table from '../../_ui/log-table.module.css'
import css from './activity.module.css'

type Query = paths['/v1/admin/activity']['get']['parameters']['query']
type Filter = Omit<Query, 'from' | 'until'> & { range: string; start: string; end: string }
const day = 86400000
const date = (time: number) => new Date(time).toISOString().slice(0, 10)
function today(): Filter {
  const now = date(Date.now())
  return { range: '1', start: now, end: now, page: 1 }
}

export function Activity(props: WorkspaceProps) {
  if (!props.email)
    return (
      <main lang={props.lang}>
        {props.retry ? (
          <button onClick={props.retry}>{props.t('Retry', '重试')}</button>
        ) : (
          props.t('Please wait…', '请稍候…')
        )}
      </main>
    )
  return <Log key={props.email} {...props} />
}

function Log(props: WorkspaceProps) {
  const { t, lang, language, logout, recheck, back } = props
  const [filter, set] = useState(today)
  const [result, show] = useState<components['schemas']['ActivityPage'] | 'failed'>()
  function change(update: Partial<Filter>) {
    show(undefined)
    set((current) => ({ ...current, page: 1, ...update }))
  }
  const { range, start, end, page = 1 } = filter
  const invalid = range === 'custom' && (!start || !end || start > end)
  useEffect(() => {
    if (invalid) return
    let stale = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      const { actor, object, action, result } = filter
      const now = Date.now()
      const tomorrow = Date.parse(date(now)) + day
      const from = new Date(
        range === 'custom'
          ? Date.parse(start)
          : range === '365'
            ? now - 365 * day
            : tomorrow - Number(range) * day,
      ).toISOString()
      const until = new Date(range === 'custom' ? Date.parse(end) + day : tomorrow).toISOString()
      try {
        const { data, response } = await api.GET('/v1/admin/activity', {
          params: { query: { actor, object, action, result, from, until, page } },
          signal: AbortSignal.timeout(10000),
        })
        if (stale) return
        if (response.status === 401 || response.status === 403) return recheck()
        if (!data) return show('failed')
        show(data)
        const oldest = data.items.at(-1)
        if (oldest) {
          const remaining =
            Date.parse(oldest.at) + 365 * day - Date.parse(data.asOf) - (Date.now() - now)
          if (remaining <= 0) show(undefined)
          timer = setTimeout(
            () => {
              if (remaining <= 30000) show(undefined)
              void load()
            },
            Math.min(30000, Math.max(1, remaining)),
          )
        }
      } catch {
        if (!stale) show('failed')
      }
    }
    timer = setTimeout(load, 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [filter, invalid])
  const title = t('Activity Logs', '操作日志')
  const data = result === 'failed' ? undefined : result
  const labels = actions(t)
  const first = (page - 1) * 8
  const actor = t('Administrator ID', '管理员编号')
  const object = t('Object ID or version', '对象编号或版本')
  return (
    <main lang={lang} className={ui.workspace + ' ' + css.activity}>
      <WorkspaceNav
        {...props}
        activity
        reset={() => {
          show(undefined)
          set(today())
        }}
      />
      <div>
        <header className="row">
          <div>
            <button onClick={back}>{t('Admin', '管理')}</button> /　<b>{title}</b>
          </div>
          <div>
            {data && stamp(data.asOf, true) + ' UTC '}
            {language}
            <button onClick={logout}>{t('Sign out', '退出登录')}</button>
          </div>
        </header>
        <div className={ui.content}>
          <div>
            <h1>{title}</h1>
            <p>
              {t(
                'Audit trail for sensitive operations. Times are shown in UTC.',
                '查询敏感操作记录。时间均为 UTC。',
              )}
            </p>
          </div>
          <section className={table.list}>
            <div className={table.filters}>
              <div className={css.search}>
                <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
                  <circle cx="7" cy="7" r="6" />
                  <path d="M11 11L16 16" />
                </svg>
                <input
                  type="search"
                  aria-label={object}
                  placeholder={object}
                  maxLength={80}
                  value={filter.object ?? ''}
                  onChange={(e) => change({ object: e.target.value || undefined })}
                />
                <input
                  type="search"
                  aria-label={actor}
                  placeholder={actor}
                  maxLength={36}
                  value={filter.actor ?? ''}
                  onChange={(e) => change({ actor: e.target.value || undefined })}
                />
              </div>
              <select
                className={ui.secondary}
                aria-label={t('Time · UTC', '时间 · UTC')}
                value={range}
                onChange={(e) => change({ range: e.target.value })}
              >
                <option value="1">{t('Today', '今天')}</option>
                {[7, 30, 90].map((n) => (
                  <option key={n} value={n}>
                    {n} {t('days', '天')}
                  </option>
                ))}
                <option value="365">{t('365 days', '365 天')}</option>
                <option value="custom">{t('Date range', '起止日期')}</option>
              </select>
              <select
                className={ui.secondary}
                aria-label={t('Action', '动作')}
                value={filter.action ?? ''}
                onChange={(e) => change({ action: (e.target.value as Query['action']) || undefined })}
              >
                <option value="">{t('All actions', '全部动作')}</option>
                {Object.entries(labels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                className={ui.secondary}
                aria-label={t('Result', '结果')}
                value={filter.result ?? ''}
                onChange={(e) => change({ result: (e.target.value as Query['result']) || undefined })}
              >
                <option value="">{t('All results', '全部结果')}</option>
                <option value="success">{t('Success', '成功')}</option>
                <option value="failure">{t('Failed', '失败')}</option>
              </select>
              {range === 'custom' && (
                <div className="row">
                  <label>
                    {t('From · UTC', '开始 · UTC')}
                    <input
                      type="date"
                      value={start}
                      onChange={(e) => change({ start: e.target.value })}
                    />
                  </label>
                  <label>
                    {t('Through · UTC', '结束 · UTC')}
                    <input type="date" value={end} onChange={(e) => change({ end: e.target.value })} />
                  </label>
                </div>
              )}
            </div>
            {invalid ? (
              <p role="alert">{t('Check the date range.', '请检查起止日期。')}</p>
            ) : result === 'failed' ? (
              <p role="alert">
                {t('Unable to load logs. Check the IDs and retry.', '无法加载日志，请核对编号后重试。')}{' '}
                <button onClick={() => change({ page })}>{t('Retry', '重试')}</button>
              </p>
            ) : !data ? (
              <p>{t('Please wait…', '请稍候…')}</p>
            ) : (
              <>
                {!data.items.length ? (
                  <p>{t('No matching activity.', '没有匹配的操作。')}</p>
                ) : (
                  <div className={table.scroll + ' ' + css.scroll}>
                    <table key={page}>
                      <thead>
                        <tr>
                          {[
                            t('Time · UTC', '时间 · UTC'),
                            t('Administrator', '管理员'),
                            t('Action', '动作'),
                            t('Object', '对象'),
                            t('Reason or context', '原因或说明'),
                            t('Result', '结果'),
                          ].map((label) => (
                            <th key={label}>{label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {data.items.map((item) => (
                          <tr key={item.action + item.id}>
                            <td>
                              <details>
                                <summary>
                                  {range === '1'
                                    ? new Date(item.at).toISOString().slice(11, 16)
                                    : stamp(item.at)}
                                </summary>
                                {new Date(item.at).toISOString()}
                                <small>ID · {item.id}</small>
                              </details>
                            </td>
                            <td>
                              {item.actor ? (
                                <details>
                                  <summary>{item.actor.slice(0, 8)}</summary>
                                  {item.actor}
                                </details>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td>
                              {item.action === 'grant' && item.quantity
                                ? t('Grant ' + item.quantity + ' scans', '补发 ' + item.quantity + ' 次')
                                : labels[item.action]}
                            </td>
                            <td>
                              {item.object && item.object.length > 12 ? (
                                <details>
                                  <summary>{item.object.slice(0, 8)}</summary>
                                  {item.object}
                                </details>
                              ) : (
                                (item.object ?? '—')
                              )}
                            </td>
                            <td>
                              <Context item={item} t={t} />
                            </td>
                            <td>
                              <span className={item.success ? css.success : css.failed}>
                                {item.success ? t('Success', '成功') : t('Failed', '失败')}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className={'row ' + table.paging}>
                  {t('Showing ', '显示 ')}
                  {data.items.length ? first + 1 : 0}–{data.items.length ? first + data.items.length : 0}
                  {t(' of ', ' / ')}
                  {data.total}
                  <div className="row">
                    <button
                      className={ui.secondary}
                      disabled={page === 1}
                      onClick={() => change({ page: page - 1 })}
                    >
                      {t('Previous', '上一页')}
                    </button>
                    <button
                      className={ui.secondary}
                      disabled={first + data.items.length >= data.total}
                      onClick={() => change({ page: page + 1 })}
                    >
                      {t('Next', '下一页')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
