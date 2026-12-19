import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import ui from '../../_ui/workspace.module.css'
import { Details, Expired, stamp, type Translate } from './details'
import css from './feedback.module.css'

const day = 86400000
const date = (time: number) => new Date(time).toISOString().slice(0, 10)
type Props = {
  t: Translate
  lang: string
  language: React.ReactNode
  email?: string
  back: () => void
  logout: () => void
  navigate: (page: 'catalog' | 'budgets') => void
  recheck: () => void
  retry?: () => void
}

export function Feedback(props: Props) {
  const { email, retry, t, lang } = props
  if (!email)
    return (
      <main lang={lang}>
        {retry ? <button onClick={retry}>{t('Retry', '重试')}</button> : t('Please wait…', '请稍候…')}
      </main>
    )
  return <Inbox {...props} key={email} />
}

function Inbox({ t, lang, language, email, back, logout, navigate, recheck }: Props) {
  const [player, setPlayer] = useState('')
  const [range, setRange] = useState('7')
  const [start, setStart] = useState(() => date(Date.now() - 6 * day))
  const [end, setEnd] = useState(() => date(Date.now()))
  const [page, setPage] = useState(1)
  const [selected, select] = useState<string>()
  const [showExpired, setShowExpired] = useState(false)
  const [revision, refresh] = useState(0)
  const [result, setResult] = useState<components['schemas']['FeedbackPage'] | 'failed'>()
  const invalid = range === 'custom' && (!start || !end || start > end)
  function reset(next = 1) {
    setPage(next)
    select(undefined)
    setShowExpired(false)
    setResult(undefined)
    refresh((n) => n + 1)
  }
  useEffect(() => {
    if (invalid) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      const now = Date.now()
      const tomorrow = Date.parse(date(now)) + day
      const from = new Date(
        range === 'custom' ? Date.parse(start) : tomorrow - Number(range) * day,
      ).toISOString()
      const until = new Date(range === 'custom' ? Date.parse(end) + day : tomorrow).toISOString()
      try {
        const { data, response } = await api.GET('/v1/admin/feedback', {
          params: { query: { player, from, until, page } },
          signal: AbortSignal.timeout(10000),
        })
        if (stopped) return
        if (response.status === 401 || response.status === 403) return recheck()
        if (!data) return setResult('failed')
        const deadlines = data.items.flatMap((item) => [
          item.expiresAt,
          ...item.attachments.map((a) => a.expiresAt),
        ])
        const remaining =
          Math.min(...deadlines.map(Date.parse)) - Date.parse(data.asOf) - (Date.now() - now)
        if (remaining > 0) setResult(data)
        timer = setTimeout(
          () => {
            if (remaining <= 30000) setResult(undefined)
            void load()
          },
          Math.min(remaining, 30000),
        )
      } catch {
        if (!stopped) setResult('failed')
      }
    }
    timer = setTimeout(load, 200)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [player, range, start, end, page, revision, invalid])

  const data = result === 'failed' ? undefined : result
  const item = data?.items.find((row) => row.id === selected) ?? data?.items[0]
  const expired = showExpired && item && item.attachmentCount > 0 && !item.attachments.length
  const title = t('Feedback', '反馈')
  const first = (page - 1) * 7
  const find = t('Find player', '查找玩家')
  const received = t('Received · UTC', '收到时间 · UTC')
  return (
    <main className={ui.workspace} lang={lang}>
      <aside>
        <div className="brand" role="img" aria-label="DarwinDex" />
        <h3>{t('Workspace', '管理区')}</h3>
        <button className={css.inactive} onClick={back}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 2H7V7H2ZM10 2H15V7H10ZM2 10H7V15H2ZM10 10H15V15H10Z" />
          </svg>
          {t('Admin workspace', '管理首页')}
        </button>
        <button className={css.inactive} onClick={() => navigate('catalog')}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M1 3H6L9 5L12 3H17V15H12L9 17L6 15H1ZM9 5V17" />
          </svg>
          {t('Species', '物种')}
        </button>
        <button aria-current="page" onClick={() => reset()}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 2H16V13H6L2 17ZM5 6H13M5 9H10" />
          </svg>
          {title}
        </button>
        <h3>{t('Administration', '管理设置')}</h3>
        <button className={css.inactive} onClick={() => navigate('budgets')}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 3H16V15H2ZM2 7H16M5 10H9" />
          </svg>
          {t('Usage & Budget', '用量与预算')}
        </button>
        <footer>
          {email}
          <small>{t('Administrator', '管理员')}</small>
        </footer>
      </aside>
      <div>
        <header className="row">
          <div>
            <button onClick={back}>{t('Admin', '管理')}</button> / <b>{title}</b>
          </div>
          <div>
            {data && stamp(data.asOf, true) + ' UTC '}
            {language}
            <button onClick={logout}>{t('Sign out', '退出登录')}</button>
          </div>
        </header>
        <div className={ui.content}>
          {expired ? (
            <Expired item={item} t={t} back={() => setShowExpired(false)} />
          ) : (
            <>
              <div className="row">
                <div>
                  <h1>{title}</h1>
                  <p>
                    {t(
                      'Read messages and attachments in reverse chronological order.',
                      '按时间倒序查看反馈和附件。',
                    )}
                  </p>
                </div>
                <button
                  className={ui.secondary}
                  onClick={() => {
                    setRange('365')
                    reset()
                  }}
                >
                  {t('Older feedback', '历史反馈')}
                </button>
              </div>
              <div className={ui.columns}>
                <section className={css.list}>
                  <div className={css.filters}>
                    <label className={css.search}>
                      <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
                        <path d="M4 2H10V4H12V10H10V12H4V10H2V4H4ZM11 11L16 16" />
                      </svg>
                      <input
                        type="search"
                        aria-label={find}
                        placeholder={find}
                        maxLength={254}
                        value={player}
                        onChange={(e) => {
                          setPlayer(e.target.value)
                          reset()
                        }}
                      />
                    </label>
                    <select
                      className={ui.secondary}
                      aria-label={received}
                      value={range}
                      onChange={(e) => {
                        setRange(e.target.value)
                        reset()
                      }}
                    >
                      {[7, 30, 90, 365].map((n) => (
                        <option key={n} value={n}>
                          {t('Last ' + n + ' days', '近 ' + n + ' 天')}
                        </option>
                      ))}
                      <option value="custom">{t('Date range', '起止日期')}</option>
                    </select>
                    {range === 'custom' && (
                      <div className="row">
                        <label>
                          {t('From · UTC', '开始 · UTC')}
                          <input
                            type="date"
                            value={start}
                            onChange={(e) => {
                              setStart(e.target.value)
                              reset()
                            }}
                          />
                        </label>
                        <label>
                          {t('Through · UTC', '结束 · UTC')}
                          <input
                            type="date"
                            value={end}
                            onChange={(e) => {
                              setEnd(e.target.value)
                              reset()
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                  <div className={css.head}>
                    <span>{t('Player', '玩家')}</span>
                    <span>{received}</span>
                    <span>{t('Context', '关联')}</span>
                  </div>
                  {invalid ? (
                    <div role="alert">{t('Check the date range.', '请检查起止日期。')}</div>
                  ) : result === 'failed' ? (
                    <div role="alert">
                      {t('Unable to load feedback.', '反馈加载失败。')}{' '}
                      <button onClick={() => reset(page)}>{t('Retry', '重试')}</button>
                    </div>
                  ) : !data ? (
                    <p>{t('Please wait…', '请稍候…')}</p>
                  ) : !item ? (
                    <p>{t('No feedback found.', '没有找到反馈。')}</p>
                  ) : (
                    data.items.map((row) => (
                      <button
                        className={css.row}
                        key={row.id}
                        aria-pressed={item.id === row.id}
                        onClick={() => {
                          select(row.id)
                          setShowExpired(true)
                        }}
                      >
                        <span>
                          <b>{row.nickname}</b>
                          <small title={row.playerId}>{row.playerId.slice(0, 8)}</small>
                        </span>
                        <span>{stamp(row.createdAt)}</span>
                        <span>
                          {row.card ? (
                            <span className={css.tag}>{t('Card', '卡片')}</span>
                          ) : (
                            t('Profile', '个人资料')
                          )}
                        </span>
                      </button>
                    ))
                  )}
                  {data && (
                    <div className={'row ' + css.paging}>
                      <span>
                        {t('Showing ', '显示 ')}
                        {item ? first + 1 : 0}-{first + data.items.length}
                        {t(' of ', ' / ')}
                        {data.total}
                      </span>
                      <div className="row">
                        <button
                          className={ui.secondary}
                          disabled={page === 1}
                          onClick={() => reset(page - 1)}
                        >
                          {t('Previous', '上一页')}
                        </button>
                        <button
                          className={ui.secondary}
                          disabled={first + 7 >= data.total}
                          onClick={() => reset(page + 1)}
                        >
                          {t('Next', '下一页')}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
                {item && (
                  <Details item={item} key={item.id} t={t} openExpired={() => setShowExpired(true)} />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
