import { useState, useEffect } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { money } from '../budgets'
import { stamp } from '../../_lib/stamp'
import { Paging } from './paging'
import { outcome } from './timeline'
import { ScanDetail, balance, reason } from './scan-detail'
import css from './players.module.css'
import ui from '../../_ui/workspace.module.css'

type List = components['schemas']['AdminScans']
type Filters = List['filters']
type Query = { filters: Filters; history: string[]; id?: string }
type Props = WorkspaceProps & { source?: string; returnToPlayer?: () => void }

export function Scans(props: Props) {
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
  return <Records key={props.email} {...props} />
}
function Records({
  t,
  lang,
  language,
  logout,
  back,
  navigate,
  recheck,
  email,
  source,
  returnToPlayer,
}: Props) {
  const [query, set] = useState<Query>({
    filters: { q: '', day: '', outcome: '', species: '' },
    history: [],
    id: source,
  })
  const { filters, history, id } = query
  const [result, show] = useState<List | components['schemas']['AdminScan'] | 'failed' | 'missing'>()
  function go(next: Query) {
    show(undefined)
    set(next)
    window.scrollTo(0, 0)
  }
  function filter(change: Partial<Filters>) {
    go({ history: [], filters: { ...filters, ...change } })
  }
  const list = () => go({ history, filters })
  useEffect(() => {
    let stale = false
    async function load() {
      try {
        const signal = AbortSignal.timeout(10000)
        const { data, response } = id
          ? await api.GET('/v1/admin/scans/{id}', { params: { path: { id } }, signal })
          : await api.GET('/v1/admin/scans', {
              params: { query: { ...filters, after: history.at(-1) } },
              signal,
            })
        if (stale) return
        if ([401, 403].includes(response.status)) return recheck()
        show(data ?? (response.status === 404 ? 'missing' : 'failed'))
      } catch {
        if (!stale) show('failed')
      }
    }
    const timer = setTimeout(load, id ? 0 : 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])
  const title = t('Scans', '扫描')
  const search = t('Search scan or player ID', '搜索扫描或玩家 ID')
  const page = typeof result === 'object' && 'items' in result ? result : undefined
  const scan = typeof result === 'object' && 'calls' in result ? result : undefined
  return (
    <main className={ui.workspace} lang={lang}>
      <WorkspaceNav {...{ t, back, navigate, email }} scans reset={list} />
      <div>
        <header className="row">
          <div>
            <button onClick={back}>{t('Admin', '管理')}</button> /{' '}
            <button onClick={list}>
              <b>{title}</b>
            </button>
            {id && ' / ' + id.slice(0, 8)}
          </div>
          <div>
            {language}
            <button onClick={logout}>{t('Sign out', '退出登录')}</button>
          </div>
        </header>
        <div className={ui.content}>
          {id ? (
            <div className="row">
              <div>
                <h1 title={id}>{id.slice(0, 8)}</h1>
                {scan && (
                  <p>
                    {scan.nickname} · {scan.playerId.slice(0, 8)} ·{' '}
                    {stamp(scan.receivedAt, true).split(' · ')[0]} · {t('Read only', '只读')}
                  </p>
                )}
              </div>
              <button className={ui.secondary} onClick={id === source ? returnToPlayer : list}>
                {id === source ? t('Back to source', '返回关联记录') : t('Back to scans', '返回扫描')}
              </button>
            </div>
          ) : (
            <>
              <div>
                <h1>{title}</h1>
                <p>
                  {page?.total ?? '-'}{' '}
                  {t(
                    'received · Each original submission is counted once.',
                    '次扫描 · 每次原始提交只计一次。',
                  )}
                </p>
              </div>
              <section className={css.list}>
                <div className={css.filters}>
                  <input
                    type="search"
                    aria-label={search}
                    placeholder={search}
                    maxLength={36}
                    value={filters.q}
                    onChange={(e) => filter({ q: e.target.value.trim() })}
                  />
                  <input
                    className={ui.secondary}
                    type="date"
                    aria-label={t('Received · UTC', '接收 · UTC')}
                    value={filters.day}
                    onChange={(e) => filter({ day: e.target.value })}
                  />
                  <select
                    className={ui.secondary}
                    aria-label={t('Outcome', '结果')}
                    value={filters.outcome}
                    onChange={(e) => filter({ outcome: e.target.value as Filters['outcome'] })}
                  >
                    <option value="">{t('All outcomes', '全部结果')}</option>
                    {(
                      [
                        'manual',
                        'automatic',
                        'pending',
                        'discarded',
                        'deleted',
                        'processing',
                        'no_card',
                      ] as const
                    ).map((k) => (
                      <option key={k} value={k}>
                        {outcome(t, k)}
                      </option>
                    ))}
                    {(['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed'] as const).map(
                      (k) => (
                        <option key={k} value={k}>
                          {reason(t, k)}
                        </option>
                      ),
                    )}
                  </select>
                  <select
                    className={ui.secondary}
                    aria-label={t('Species', '物种')}
                    value={filters.species}
                    onChange={(e) => filter({ species: e.target.value })}
                  >
                    <option value="">{t('All species', '全部物种')}</option>
                    {Array.from(new Set([filters.species, ...(page?.species ?? [])]))
                      .filter(Boolean)
                      .map((s) => (
                        <option key={s} value={s} title={s}>
                          {s.slice(0, 8)}
                        </option>
                      ))}
                  </select>
                </div>
                {page && (
                  <>
                    <div className={css.scroll}>
                      <table className={css.scans}>
                        <thead>
                          <tr>
                            <th>{t('Scan', '扫描')}</th>
                            <th>{t('Player', '玩家')}</th>
                            <th>{t('Received · UTC', '接收 · UTC')}</th>
                            <th>{t('Identification', '识别')}</th>
                            <th>{t('Outcome', '结果')}</th>
                            <th>{t('Balance', '次数')}</th>
                            <th>{t('Cost', '费用')}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {page.items.map((row) => {
                            const inspect = () => go({ ...query, id: row.scanId })
                            return (
                              <tr key={row.scanId}>
                                <td>
                                  <button title={row.scanId} onClick={inspect}>
                                    {row.scanId.slice(0, 8)}
                                  </button>
                                </td>
                                <td title={row.playerId}>{row.playerId.slice(0, 8)}</td>
                                <td>{stamp(row.receivedAt)}</td>
                                <td title={row.speciesId ?? undefined}>
                                  <b>{row.name ? t(row.name.en, row.name.zh) : '-'}</b>
                                  <small>{row.scientificName}</small>
                                </td>
                                <td>
                                  <span
                                    data-outcome={row.outcome}
                                    className={
                                      row.reason === 'failed'
                                        ? css.disabled
                                        : ['automatic', 'manual'].includes(row.outcome)
                                          ? css.active
                                          : css.other
                                    }
                                  >
                                    {row.reason ? reason(t, row.reason) : outcome(t, row.outcome)}
                                  </span>
                                  {row.deletedAt && <small>{outcome(t, 'deleted')}</small>}
                                </td>
                                <td>{balance(t, row.balance)}</td>
                                <td>
                                  {money(row.paid)}
                                  {(row.unknown > 0 || !!row.reserved) && (
                                    <small>
                                      {row.unknown ? t('Review', '待核对') : t('Held', '预留')}{' '}
                                      {money(row.unknown ? row.reviewing : row.reserved)}
                                    </small>
                                  )}
                                </td>
                                <td>
                                  <button onClick={inspect}>{t('Inspect', '查看')}</button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                    {!page.items.length && (
                      <p>{t('No scans match these filters.', '没有符合条件的扫描。')}</p>
                    )}
                    <Paging
                      t={t}
                      data={page}
                      history={history}
                      go={(history) => go({ ...query, history })}
                    />
                  </>
                )}
              </section>
            </>
          )}
          {!result ? (
            <p>{t('Please wait…', '请稍候…')}</p>
          ) : typeof result === 'string' ? (
            <div role="alert">
              {result === 'missing'
                ? t('Scan unavailable.', '扫描不可用。')
                : t('Unable to load records.', '记录加载失败。')}{' '}
              <button onClick={() => go({ ...query })}>{t('Retry', '重试')}</button>
            </div>
          ) : (
            scan && <ScanDetail scan={scan} t={t} />
          )}
        </div>
      </div>
    </main>
  )
}
