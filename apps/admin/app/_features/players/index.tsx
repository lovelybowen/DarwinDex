import { useEffect, useState } from 'react'
import type { components, paths } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { stamp } from '../../_lib/stamp'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import { Collection } from './collection'
import { Account, Person } from './details'
import css from './players.module.css'

type Filters = Required<NonNullable<paths['/v1/admin/players']['get']['parameters']['query']>>
type Request =
  | { kind: 'users'; filters: Filters }
  | { kind: 'account'; id: string; page: number }
  | { kind: 'dex'; id: string; page: number; species: string; accountPage: number }
type Result =
  | { kind: 'users'; data: components['schemas']['AdminPlayers'] }
  | { kind: 'account'; data: components['schemas']['AdminPlayer'] }
  | { kind: 'dex'; data: components['schemas']['AdminDex'] }
  | 'missing'
  | 'failed'
const initial: Filters = { q: '', access: 'all', days: '0', page: 1 }
export function Players(props: WorkspaceProps) {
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

function Directory({ t, lang, email, language, back, navigate, logout, recheck }: WorkspaceProps) {
  const [filters, setFilters] = useState(initial)
  const [request, setRequest] = useState<Request>({ kind: 'users', filters })
  const [result, show] = useState<Result>()
  function go(next: Request) {
    show(undefined)
    setRequest(next)
    if (next.kind === 'users') setFilters(next.filters)
    window.scrollTo(0, 0)
  }
  function filter(change: Partial<Filters>) {
    go({ kind: 'users', filters: { ...filters, page: 1, ...change } })
  }
  useEffect(() => {
    let stale = false
    async function load() {
      const signal = AbortSignal.timeout(10000)
      try {
        const reply =
          request.kind === 'users'
            ? await api.GET('/v1/admin/players', { params: { query: request.filters }, signal })
            : request.kind === 'account'
              ? await api.GET('/v1/admin/players/{id}', {
                  params: { path: { id: request.id }, query: { page: request.page } },
                  signal,
                })
              : await api.GET('/v1/admin/players/{id}/dex', {
                  params: {
                    path: { id: request.id },
                    query: { page: request.page, species: request.species },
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
  const users = () => go({ kind: 'users', filters })
  const title = t('Users', '用户')
  const search = t('Search by email, nickname or ID', '搜索邮箱、昵称或 ID')
  const page = request.kind === 'users' ? filters.page : request.page
  const turn = (page: number) => (request.kind === 'users' ? filter({ page }) : go({ ...request, page }))
  const first = (page - 1) * 8
  const paging = typeof result === 'object' &&
    (result.kind !== 'dex' || result.data.total > 8 || page > 1) && (
      <div className={'row ' + css.paging}>
        <span>
          {t('Showing ', '显示 ')}
          {result.data.items.length ? first + 1 : 0}-
          {result.data.items.length ? first + result.data.items.length : 0}
          {t(' of ', ' / ')}
          {result.data.total}
        </span>
        <div className="row">
          <button className={ui.secondary} disabled={page === 1} onClick={() => turn(page - 1)}>
            {t('Previous', '上一页')}
          </button>
          <button
            className={ui.secondary}
            disabled={first + 8 >= result.data.total}
            onClick={() => turn(page + 1)}
          >
            {t('Next', '下一页')}
          </button>
        </div>
      </div>
    )
  return (
    <main className={ui.workspace} lang={lang}>
      <WorkspaceNav t={t} back={back} navigate={navigate} email={email} users reset={users} />
      <div>
        <header className="row">
          <div>
            <button onClick={back}>{t('Admin', '管理')}</button> /{' '}
            <button onClick={users}>
              <b>{title}</b>
            </button>
            {typeof result === 'object' && result.kind === 'account' && ' / ' + result.data.nickname}
          </div>
          <div>
            {language}
            <button onClick={logout}>{t('Sign out', '退出登录')}</button>
          </div>
        </header>
        <div className={ui.content}>
          {request.kind === 'users' && (
            <>
              <div>
                <h1>{title}</h1>
                <p>
                  {t(
                    'Find a player by account ID, email or nickname.',
                    '按账号 ID、邮箱或昵称查找玩家。',
                  )}
                </p>
              </div>
              <section className={css.list}>
                <div className={css.filters}>
                  <input
                    type="search"
                    maxLength={254}
                    aria-label={search}
                    placeholder={search}
                    value={filters.q}
                    onChange={(e) => filter({ q: e.target.value })}
                  />
                  <select
                    className={ui.secondary}
                    aria-label={t('Access', '账号状态')}
                    value={filters.access}
                    onChange={(e) => filter({ access: e.target.value as Filters['access'] })}
                  >
                    <option value="all">{t('All access', '全部状态')}</option>
                    <option value="active">{t('Active', '正常')}</option>
                    <option value="disabled">{t('Disabled', '已停用')}</option>
                  </select>
                  <select
                    className={ui.secondary}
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
                  </select>
                </div>
                {typeof result === 'object' && result.kind === 'users' && (
                  <>
                    <div className={css.scroll}>
                      <table className={css.users}>
                        <thead>
                          <tr>
                            <th>{t('Player', '玩家')}</th>
                            <th>{t('Joined', '注册时间')}</th>
                            <th>{t('Last sign-in · UTC', '最近登录 · UTC')}</th>
                            <th>{t('Level', '等级')}</th>
                            <th>{t('Cards', '卡数')}</th>
                            <th>{t('Scans left', '剩余次数')}</th>
                            <th>{t('Access', '状态')}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {result.data.items.map((p) => (
                            <tr key={p.id}>
                              <td>
                                <Person player={p} />
                              </td>
                              <td>{stamp(p.joinedAt, true).split(' · ')[0]}</td>
                              <td>{p.lastLoginAt ? stamp(p.lastLoginAt) : '-'}</td>
                              <td>{p.level}</td>
                              <td>{p.cards}</td>
                              <td>{p.remaining}</td>
                              <td>
                                <span className={p.disabled ? css.disabled : css.active}>
                                  {p.disabled ? t('Disabled', '已停用') : t('Active', '正常')}
                                </span>
                              </td>
                              <td>
                                <button onClick={() => go({ kind: 'account', id: p.id, page: 1 })}>
                                  {t('View', '查看')}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {!result.data.items.length && (
                      <p>
                        {t(
                          'No users found. Try another search or filter.',
                          '没有找到玩家，请修改搜索条件或筛选项。',
                        )}
                      </p>
                    )}
                    {paging}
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
                ? t('Account unavailable.', '账号不可用。')
                : t('Unable to load records.', '记录加载失败。')}
              <button onClick={() => go({ ...request })}>{t('Retry', '重试')}</button>
            </div>
          ) : result.kind === 'account' && request.kind === 'account' ? (
            <Account
              t={t}
              data={result.data}
              paging={paging}
              dex={() => go({ kind: 'dex', id: request.id, page: 1, species: '', accountPage: page })}
            />
          ) : result.kind === 'dex' && request.kind === 'dex' ? (
            <Collection
              english={lang === 'en'}
              t={t}
              data={result.data}
              paging={paging}
              species={request.species}
              filter={(species) => go({ ...request, species, page: 1 })}
              back={() => go({ kind: 'account', id: request.id, page: request.accountPage })}
            />
          ) : null}
        </div>
      </div>
    </main>
  )
}
