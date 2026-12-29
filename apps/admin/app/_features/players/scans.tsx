import { ReadError, NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { scrollToContentStart } from '../../_lib/scroll'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Button } from '../../_ui/base/button'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useState, useEffect } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { money } from '../budgets'
import { Paging } from './paging'
import { userTime } from './timeline'
import { ScanDetail } from './scan-detail'
import { ScanFilters, initial } from './scan-filters'
import { ScanOutcome, balance } from './scan-outcome'
import detail from './scan-detail.module.css'
import css from './players.module.css'
import ui from '../../_ui/workspace.module.css'

type List = components['schemas']['AdminScans']
type Filters = List['filters']
type Query = { filters: Filters; history: string[] }
type Props = WorkspaceProps & { scanId?: string; source?: string; returnToPlayer?: () => void }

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
function Records(props: Props) {
  const { t, lang, recheck, source, returnToPlayer } = props
  const [query, set] = useState<Query>({
    filters: initial,
    history: [],
  })
  const { filters, history } = query
  const id = source ?? props.scanId
  type Result = List | components['schemas']['AdminScan'] | 'failed' | 'missing'
  const [loaded, show] = useState<{ id?: string; result: Result }>()
  const result = loaded?.id === id ? loaded?.result : undefined
  function go(next: Query) {
    show(undefined)
    set(next)
    scrollToContentStart()
  }
  function filter(change: Partial<Filters>) {
    go({ history: [], filters: { ...filters, ...change } })
  }
  const list = () => props.navigate('scans')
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
        show({ id, result: data ?? (response.status === 404 ? 'missing' : 'failed') })
      } catch {
        if (!stale) show({ id, result: 'failed' })
      }
    }
    const timer = setTimeout(load, id ? 0 : 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, id])
  const page = typeof result === 'object' && 'items' in result ? result : undefined
  const scan = typeof result === 'object' && 'calls' in result ? result : undefined
  const columns = [
    t('Scan · UTC', '扫描 · UTC'),
    t('Player', '玩家'),
    t('Identification', '识别'),
    t('Outcome', '结果'),
    t('Balance', '次数'),
    t('Cost', '费用'),
  ]
  return (
    <main className={ui.workspace} lang={lang}>
      <WorkspaceNav
        {...props}
        section="scans"
        reset={id ? list : () => go({ history, filters })}
        detail={id?.slice(0, 8)}
      >
        <div className={ui.content}>
          {id && (
            <div className={detail.scanIdentity}>
              <Button
                variant="outline"
                size="icon"
                title={
                  id === source ? t('Back to source', '返回关联记录') : t('Back to scans', '返回扫描')
                }
                aria-label={
                  id === source ? t('Back to source', '返回关联记录') : t('Back to scans', '返回扫描')
                }
                onClick={id === source ? returnToPlayer : list}
              >
                <ArrowLeft />
              </Button>
              <h1 className="sr-only" data-slot="page-title">
                {t('Scan ID', '扫描编号')} {id}
              </h1>
              <b title={id}>
                {t('Scan ID', '扫描编号')} · {id.slice(0, 8)}
              </b>
              {scan && (
                <>
                  <ScanOutcome scan={scan} t={t} />
                  <time>{userTime(scan.receivedAt, true)} UTC</time>
                </>
              )}
            </div>
          )}
          {!id && (
            <>
              <PageTitle title={t('Scans', '扫描')} />
              <section className={css.list}>
                <ScanFilters filters={filters} filter={filter} species={page?.species} t={t} />
                {page && (
                  <>
                    <Table containerClassName={css.scroll} className={css.scans}>
                      <TableHeader>
                        <TableRow>
                          {columns.map((label) => (
                            <TableHead key={label}>{label}</TableHead>
                          ))}
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {page.items.map((row) => {
                          const inspect = () => {
                            window.history.pushState(null, '', '/scans/' + row.scanId)
                            scrollToContentStart()
                          }
                          return (
                            <TableRow key={row.scanId}>
                              <TableCell>
                                <Button
                                  variant="link"
                                  size="sm"
                                  className="px-0 font-mono"
                                  title={row.scanId}
                                  onClick={inspect}
                                >
                                  {row.scanId.slice(0, 8)}
                                </Button>
                                <small>{userTime(row.receivedAt)}</small>
                              </TableCell>
                              <TableCell
                                className="font-mono text-xs"
                                data-label={columns[1]}
                                title={row.playerId}
                              >
                                {row.playerId.slice(0, 8)}
                              </TableCell>
                              <TableCell data-label={columns[2]} title={row.speciesId ?? undefined}>
                                <b>{row.name ? t(row.name.en, row.name.zh) : '-'}</b>
                                <small>{row.scientificName}</small>
                              </TableCell>
                              <TableCell data-label={columns[3]}>
                                <ScanOutcome scan={row} t={t} />
                              </TableCell>
                              <TableCell data-label={columns[4]}>{balance(t, row.balance)}</TableCell>
                              <TableCell data-label={columns[5]}>
                                {money(row.paid)}
                                {row.unknown > 0 && (
                                  <small>
                                    {t('Review', '待核对')} {money(row.reviewing)}
                                  </small>
                                )}
                                {!!row.reserved && (
                                  <small>
                                    {t('Held', '预留')} {money(row.reserved)}
                                  </small>
                                )}
                              </TableCell>
                              <TableCell>
                                <Button variant="link" size="sm" onClick={inspect}>
                                  {t('Inspect', '查看')}
                                  <ChevronRight aria-hidden />
                                </Button>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                    {!page.items.length && (
                      <NoResults>{t('No scans match these filters.', '没有符合条件的扫描。')}</NoResults>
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
            <Pending>{t('Please wait…', '请稍候…')}</Pending>
          ) : typeof result === 'string' ? (
            <ReadError>
              {result === 'missing'
                ? t('Scan unavailable.', '扫描不可用。')
                : t('Unable to load records.', '记录加载失败。')}{' '}
              <Button variant="outline" onClick={() => go({ ...query })}>
                {t('Retry', '重试')}
              </Button>
            </ReadError>
          ) : (
            scan && <ScanDetail key={scan.scanId} scan={scan} t={t} />
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
