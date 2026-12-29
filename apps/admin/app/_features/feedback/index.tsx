import { ReadError, NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { scrollToContentStart } from '../../_lib/scroll'
import { Badge } from '../../_ui/base/badge'
import { Search, ChevronRight, RotateCcw, Paperclip } from 'lucide-react'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Button } from '../../_ui/base/button'
import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import { ListPager } from '../../_ui/list-pager'
import { ArrowLeft } from 'lucide-react'
import { WorkspaceNav, type WorkspaceProps as Props } from '../../_ui/workspace-nav'
import { utcStamp } from '../../_lib/stamp'
import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import ui from '../../_ui/workspace.module.css'
import { Details } from './details'
import css from './feedback.module.css'

const day = 86400000
const date = (time: number) => new Date(time).toISOString().slice(0, 10)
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

function Inbox(props: Props) {
  const { t, lang, recheck } = props
  const [player, setPlayer] = useState('')
  const [range, setRange] = useState('7')
  const [start, setStart] = useState(() => date(Date.now() - 6 * day))
  const [end, setEnd] = useState(() => date(Date.now()))
  const [page, setPage] = useState(1)
  const [selected, select] = useState<string>()
  const [revision, refresh] = useState(0)
  const [result, setResult] = useState<components['schemas']['FeedbackPage'] | 'failed'>()
  const invalid = range === 'custom' && (!start || !end || start > end)
  function reset(next = 1) {
    setPage(next)
    select(undefined)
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
  const item = data?.items.find((row) => row.id === selected)
  function openItem(id?: string) {
    select(id)
    scrollToContentStart()
  }
  const first = (page - 1) * 7
  const find = t('Find player', '查找玩家')
  const received = t('Received · UTC', '收到时间 · UTC')
  return (
    <main className={ui.workspace} lang={lang}>
      <WorkspaceNav {...props} section="feedback" reset={() => reset(page)} detail={item?.nickname}>
        <div className={ui.content + ' ' + css.inbox}>
          {item ? (
            <>
              <PageTitle title={t('Feedback', '反馈') + ' · ' + item.nickname} />
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => openItem()}>
                  <ArrowLeft data-icon="inline-start" />
                  {t('Back to feedback', '返回反馈')}
                </Button>
                <Badge variant="secondary">
                  {item.card ? t('Card', '卡片') : t('Profile', '个人资料')}
                </Badge>
                <time className="ml-auto">{utcStamp(item.createdAt, true)} UTC</time>
              </div>
              <Details item={item} key={item.id} t={t} />
            </>
          ) : (
            <>
              <PageTitle title={t('Feedback', '反馈')} />
              <section className={css.list}>
                <div className={css.filters}>
                  <label className={css.search}>
                    <Search size={16} aria-hidden />
                    <Input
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
                  <div>
                    <NativeSelect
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
                    </NativeSelect>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('Reset filters', '重置筛选')}
                      title={t('Reset filters', '重置筛选')}
                      disabled={!player && range === '7'}
                      onClick={() => {
                        setPlayer('')
                        setRange('7')
                        setStart(date(Date.now() - 6 * day))
                        setEnd(date(Date.now()))
                        reset()
                      }}
                    >
                      <RotateCcw />
                    </Button>
                  </div>
                  {range === 'custom' && (
                    <div className={css.dates}>
                      <label>
                        {t('From · UTC', '开始 · UTC')}
                        <Input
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
                        <Input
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
                <div className={css.entries}>
                  {invalid ? (
                    <div role="alert">{t('Check the date range.', '请检查起止日期。')}</div>
                  ) : result === 'failed' ? (
                    <ReadError>
                      {t('Unable to load feedback.', '反馈加载失败。')}{' '}
                      <Button variant="outline" onClick={() => reset(page)}>
                        {t('Retry', '重试')}
                      </Button>
                    </ReadError>
                  ) : !data ? (
                    <Pending>{t('Please wait…', '请稍候…')}</Pending>
                  ) : !data.items.length ? (
                    <NoResults>{t('No feedback found.', '没有找到反馈。')}</NoResults>
                  ) : (
                    <Table aria-label={t('Feedback', '反馈')}>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('Player', '玩家')}</TableHead>
                          <TableHead>{t('Type', '类型')}</TableHead>
                          <TableHead>{t('Message', '反馈内容')}</TableHead>
                          <TableHead>{t('Attachments', '附件')}</TableHead>
                          <TableHead>{received}</TableHead>
                          <TableHead>{t('Actions', '操作')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.items.map((row) => (
                          <TableRow key={row.id}>
                            <TableCell title={row.playerId}>
                              <b>{row.nickname}</b>
                              <small className="font-mono">{row.playerId.slice(0, 8)}</small>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {row.card ? t('Card', '卡片') : t('Profile', '个人资料')}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span className={css.excerpt}>{row.message}</span>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-1.5">
                                <Paperclip size={14} aria-hidden />
                                {row.attachmentCount && !row.attachments.length
                                  ? t('Expired', '已过期')
                                  : row.attachmentCount}
                              </span>
                            </TableCell>
                            <TableCell>
                              <time>{utcStamp(row.createdAt)}</time>
                            </TableCell>
                            <TableCell>
                              <Button variant="link" size="sm" onClick={() => openItem(row.id)}>
                                {t('View', '查看')}
                                <ChevronRight aria-hidden />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
                {data && (
                  <div className={css.footer}>
                    <time>{utcStamp(data.asOf)} UTC</time>
                    <ListPager
                      t={t}
                      className={css.paging}
                      first={first}
                      count={data.items.length}
                      total={data.total}
                      previous={page > 1 ? () => reset(page - 1) : undefined}
                      next={first + 7 < data.total ? () => reset(page + 1) : undefined}
                    />
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
