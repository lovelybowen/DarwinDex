import { ReadError, NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { scrollToContentStart } from '../../_lib/scroll'
import { Badge } from '../../_ui/base/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import { Button } from '../../_ui/base/button'
import { Scans } from './scans'
import { Paging } from './paging'
export { Scans }
import { useEffect, useState } from 'react'
import type { components, paths } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { ChevronRight, Search, RotateCcw } from 'lucide-react'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import { Collection } from './collection'
import { Account, Person } from './details'
import { userTime } from './timeline'
import css from './players.module.css'

type Filters = Required<
  Omit<NonNullable<paths['/v1/admin/players']['get']['parameters']['query']>, 'after'>
>
type Request = { history: string[] } & (
  | { kind: 'users'; filters: Filters }
  | { kind: 'account'; id: string }
  | { kind: 'dex'; id: string; species: string; selectedScan?: string }
)
type Result =
  | { kind: 'users'; data: components['schemas']['AdminPlayers'] }
  | { kind: 'account'; data: components['schemas']['AdminPlayer'] }
  | { kind: 'dex'; data: components['schemas']['AdminDex'] }
  | 'missing'
  | 'failed'
const initial: Filters = { q: '', access: 'all', days: '0' }
type Props = WorkspaceProps & { playerId?: string; dexOpen?: boolean }
type ListRequest = Extract<Request, { kind: 'users' }>

const scansPerPage = 10

// The API returns up to eight scans per cursor. Page from the last row actually displayed.
async function readAccount(id: string, after: string | undefined, signal: AbortSignal) {
  const read = (after?: string) =>
    api.GET('/v1/admin/players/{id}', { params: { path: { id }, query: { after } }, signal })
  const reply = await read(after)
  const { data } = reply
  if (!data) return reply
  const cursor = data.items.at(-1)?.cursor
  if (cursor && data.items.length < scansPerPage && data.first + data.items.length < data.total) {
    const more = await read(cursor)
    if (!more.data) return more
    data.items = data.items.concat(more.data.items).slice(0, scansPerPage)
  }
  return reply
}

export function Players(props: Props) {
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
  return <Directory key={props.email} {...props} />
}

function Directory(props: Props) {
  const [directory, remember] = useState<ListRequest>({ kind: 'users', filters: initial, history: [] })
  const [account, setAccount] = useState<Extract<Request, { kind: 'account' }>>()
  const { playerId, dexOpen } = props
  const start: Request = !playerId
    ? directory
    : dexOpen
      ? { kind: 'dex', id: playerId, history: [], species: '' }
      : account?.id === playerId
        ? account
        : { kind: 'account', id: playerId, history: [] }
  return (
    <Records
      key={playerId + ':' + start.kind}
      {...props}
      start={start}
      remember={(next) => {
        if (next.kind === 'users') remember(next)
        if (next.kind === 'account') setAccount(next)
      }}
    />
  )
}

function Records(props: Props & { start: Request; remember: (next: Request) => void }) {
  const { t, lang, email, navigate, recheck, playerId, start, remember } = props
  const [source, setSource] = useState<string>()
  const [request, setRequest] = useState<Request>(start)
  const filters = request.kind === 'users' ? request.filters : initial
  const [result, show] = useState<Result>()
  function go(next: Request) {
    show(undefined)
    setRequest(next)
    remember(next)
    scrollToContentStart()
  }
  function filter(change: Partial<Filters>) {
    go({ kind: 'users', filters: { ...filters, ...change }, history: [] })
  }
  useEffect(() => {
    let stale = false
    async function load() {
      const signal = AbortSignal.timeout(10000)
      try {
        const after = request.history.at(-1)
        const reply =
          request.kind === 'users'
            ? await api.GET('/v1/admin/players', {
                params: { query: { ...request.filters, after } },
                signal,
              })
            : request.kind === 'account'
              ? await readAccount(request.id, after, signal)
              : await api.GET('/v1/admin/players/{id}/dex', {
                  params: {
                    path: { id: request.id },
                    query: { after, species: request.species },
                  },
                  signal,
                })
        if (stale) return
        const { data, response } = reply
        if ([401, 403].includes(response.status)) return recheck()
        if (!data) return show(response.status === 404 ? 'missing' : 'failed')
        if ('balance' in data) show({ kind: 'account', data })
        else if ('species' in data) show({ kind: 'dex', data })
        else show({ kind: 'users', data })
      } catch {
        if (!stale) show('failed')
      }
    }
    const timer = setTimeout(load, request.kind === 'users' ? 180 : 0)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [request])
  const users = () => (playerId ? navigate('players') : go({ ...request }))
  function viewPlayer(id: string, dex = false) {
    if (request.kind === 'users') remember({ kind: 'account', id, history: [] })
    window.history.pushState(null, '', '/users/' + encodeURIComponent(id) + (dex ? '/dex' : ''))
    scrollToContentStart()
  }
  const search = t('Search by email, nickname or ID', '搜索邮箱、昵称或 ID')
  const { history } = request
  const paging = typeof result === 'object' &&
    (result.kind !== 'dex' || result.data.total > 8 || history.length > 0) && (
      <Paging t={t} data={result.data} history={history} go={(history) => go({ ...request, history })} />
    )
  function inspect(id: string) {
    setSource(id)
    scrollToContentStart()
  }
  if (source)
    return (
      <Scans
        {...props}
        source={source}
        navigate={(page) => {
          if (page !== 'players') return navigate(page)
          users()
        }}
        returnToPlayer={() => {
          setSource(undefined)
          go(request.kind === 'dex' ? { ...request, selectedScan: source } : { ...request })
        }}
      />
    )
  const columns = [
    t('Player', '玩家'),
    t('Access', '状态'),
    t('Joined · UTC', '注册时间 · UTC'),
    t('Last sign-in · UTC', '最近登录 · UTC'),
    t('Level', '等级'),
    t('Cards', '卡数'),
    t('Scans left', '剩余次数'),
  ]
  return (
    <main className={ui.workspace} lang={lang}>
      <WorkspaceNav
        {...props}
        section="players"
        reset={users}
        detail={
          typeof result === 'object' && result.kind === 'account'
            ? result.data.nickname
            : typeof result === 'object' && result.kind === 'dex'
              ? result.data.nickname + ' / ' + t('Dex', '图鉴')
              : undefined
        }
      >
        <div className={ui.content + (request.kind === 'account' ? ' ' + css.accountPage : '')}>
          {request.kind === 'users' && (
            <>
              <PageTitle title={t('Users', '用户')} />
              <section className={css.list}>
                <div className={css.directoryFilters}>
                  <div className="relative min-w-0">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      type="search"
                      className="pl-9"
                      maxLength={254}
                      aria-label={search}
                      placeholder={search}
                      value={filters.q}
                      onChange={(e) => filter({ q: e.target.value })}
                    />
                  </div>
                  <NativeSelect
                    aria-label={t('Access', '账号状态')}
                    value={filters.access}
                    onChange={(e) => filter({ access: e.target.value as Filters['access'] })}
                  >
                    <option value="all">{t('All access', '全部状态')}</option>
                    <option value="active">{t('Active', '正常')}</option>
                    <option value="disabled">{t('Disabled', '已停用')}</option>
                  </NativeSelect>
                  <NativeSelect
                    aria-label={t('Joined', '注册时间')}
                    value={filters.days}
                    onChange={(e) => filter({ days: e.target.value as Filters['days'] })}
                  >
                    <option value="0">{t('Joined anytime', '全部注册时间')}</option>
                    {[7, 30, 90].map((n) => (
                      <option key={n} value={n}>
                        {t('Last ' + n + ' days', '近 ' + n + ' 天')}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    variant="ghost"
                    onClick={() => filter(initial)}
                    disabled={!filters.q && filters.days === '0' && filters.access === 'all'}
                    aria-label={t('Reset filters', '重置筛选')}
                    title={t('Reset filters', '重置筛选')}
                    size="icon"
                  >
                    <RotateCcw />
                  </Button>
                </div>
                {typeof result === 'object' && result.kind === 'users' && (
                  <>
                    <Table containerClassName={css.scroll} className={css.users}>
                      <TableHeader>
                        <TableRow>
                          {columns.map((label) => (
                            <TableHead key={label}>{label}</TableHead>
                          ))}
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {result.data.items.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell>
                              <Person player={p} />
                            </TableCell>
                            <TableCell data-label={columns[1]}>
                              <Badge variant={p.disabled ? 'destructive' : 'success'}>
                                {p.disabled ? t('Disabled', '已停用') : t('Active', '正常')}
                              </Badge>
                            </TableCell>
                            <TableCell data-label={columns[2]}>
                              {userTime(p.joinedAt).slice(0, 10)}
                            </TableCell>
                            <TableCell data-label={columns[3]}>
                              {p.lastLoginAt ? userTime(p.lastLoginAt) : '-'}
                            </TableCell>
                            <TableCell data-label={columns[4]}>{p.level}</TableCell>
                            <TableCell data-label={columns[5]}>{p.cards}</TableCell>
                            <TableCell data-label={columns[6]}>{p.remaining}</TableCell>
                            <TableCell>
                              <Button variant="link" size="sm" onClick={() => viewPlayer(p.id)}>
                                {t('View', '查看')}
                                <ChevronRight aria-hidden />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {!result.data.items.length && (
                      <NoResults>
                        {t(
                          'No users found. Try another search or filter.',
                          '没有找到玩家，请修改搜索条件或筛选项。',
                        )}
                      </NoResults>
                    )}
                    {paging}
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
                ? t('Account unavailable.', '账号不可用。')
                : t('Unable to load records.', '记录加载失败。')}
              <Button variant="outline" onClick={() => go({ ...request })}>
                {t('Retry', '重试')}
              </Button>
            </ReadError>
          ) : result.kind === 'account' && request.kind === 'account' ? (
            <Account
              grant={{
                operator: email!,
                back: users,
                recheck,
                reload: () => go({ ...request }),
                updated: ({ balance, grants }) =>
                  show({ kind: 'account', data: { ...result.data, balance, grants } }),
              }}
              t={t}
              data={result.data}
              inspect={inspect}
              paging={paging}
              dex={() => viewPlayer(request.id, true)}
            />
          ) : result.kind === 'dex' && request.kind === 'dex' ? (
            <Collection
              english={lang === 'en'}
              t={t}
              data={result.data}
              inspect={inspect}
              paging={paging}
              selectedScan={request.selectedScan}
              species={request.species}
              filter={(species) => go({ ...request, species, history: [] })}
              back={() => viewPlayer(request.id)}
            />
          ) : null}
        </div>
      </WorkspaceNav>
    </main>
  )
}
