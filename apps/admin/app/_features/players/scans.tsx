import { ReadError, NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { scrollToContentStart } from '../../_lib/scroll'
import { Badge } from '../../_ui/base/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import { Button } from '../../_ui/base/button'
import { ArrowLeft } from 'lucide-react'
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
    filters: { q: '', day: '', outcome: '', species: '' },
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
  const search = t('Search scan or player ID', '搜索扫描或玩家 ID')
  const page = typeof result === 'object' && 'items' in result ? result : undefined
  const scan = typeof result === 'object' && 'calls' in result ? result : undefined
  const columns = [
    t('Scan', '扫描'),
    t('Player', '玩家'),
    t('Received · UTC', '接收 · UTC'),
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
            <div>
              <Button variant="outline" onClick={id === source ? returnToPlayer : list}>
                <ArrowLeft data-icon="inline-start" />
                {id === source ? t('Back to source', '返回关联记录') : t('Back to scans', '返回扫描')}
              </Button>
            </div>
          )}
          {id ? (
            scan && (
              <div className={css.scanIdentity}>
                <b>{scan.nickname}</b>
                <span title={scan.playerId}>
                  {t('Player ID', '玩家编号')} · {scan.playerId.slice(0, 8)}
                </span>
                <span title={id}>
                  {t('Scan ID', '扫描编号')} · {id.slice(0, 8)}
                </span>
                <time>{stamp(scan.receivedAt, true)} UTC</time>
              </div>
            )
          ) : (
            <>
              <PageTitle title={t('Scans', '扫描')} total={page?.total} />
              <section className={css.list}>
                <div className={css.filters}>
                  <Input
                    type="search"
                    aria-label={search}
                    placeholder={search}
                    maxLength={36}
                    value={filters.q}
                    onChange={(e) => filter({ q: e.target.value.trim() })}
                  />
                  <Input
                    type="date"
                    aria-label={t('Received · UTC', '接收 · UTC')}
                    value={filters.day}
                    onChange={(e) => filter({ day: e.target.value })}
                  />
                  <NativeSelect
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
                  </NativeSelect>
                  <NativeSelect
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
                  </NativeSelect>
                </div>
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
                                <button title={row.scanId} onClick={inspect}>
                                  {row.scanId.slice(0, 8)}
                                </button>
                              </TableCell>
                              <TableCell data-label={columns[1]} title={row.playerId}>
                                {row.playerId.slice(0, 8)}
                              </TableCell>
                              <TableCell data-label={columns[2]}>{stamp(row.receivedAt)}</TableCell>
                              <TableCell data-label={columns[3]} title={row.speciesId ?? undefined}>
                                <b>{row.name ? t(row.name.en, row.name.zh) : '-'}</b>
                                <small>{row.scientificName}</small>
                              </TableCell>
                              <TableCell data-label={columns[4]}>
                                <Badge
                                  variant={
                                    row.reason === 'failed'
                                      ? 'destructive'
                                      : ['automatic', 'manual'].includes(row.outcome)
                                        ? 'success'
                                        : 'secondary'
                                  }
                                >
                                  {row.reason ? reason(t, row.reason) : outcome(t, row.outcome)}
                                </Badge>
                                {row.deletedAt && <small>{outcome(t, 'deleted')}</small>}
                              </TableCell>
                              <TableCell data-label={columns[5]}>{balance(t, row.balance)}</TableCell>
                              <TableCell data-label={columns[6]}>
                                {money(row.paid)}
                                {(row.unknown > 0 || !!row.reserved) && (
                                  <small>
                                    {row.unknown ? t('Review', '待核对') : t('Held', '预留')}{' '}
                                    {money(row.unknown ? row.reviewing : row.reserved)}
                                  </small>
                                )}
                              </TableCell>
                              <TableCell>
                                <Button variant="outline" size="sm" onClick={inspect}>
                                  {t('Inspect', '查看')}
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
