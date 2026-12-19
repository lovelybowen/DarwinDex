import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { money, unitCost } from '../budgets'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { stamp } from '../../_lib/stamp'
import ui from '../../_ui/workspace.module.css'
import css from './dashboard.module.css'
import { Chart } from './chart'

type Report = components['schemas']['Dashboard']
type Props = Omit<WorkspaceProps, 'back' | 'retry'>
type Days = '7' | '30'
const pct = (value: number, total: number) =>
  total ? Number(((100 * value) / total).toFixed(1)) + '%' : '—'
const clock = (time: string) => new Date(time).toISOString().slice(11, 16)

export function Dashboard(props: Props) {
  const { t, lang, language, logout, recheck } = props
  const [days, period] = useState<Days>('7')
  const [detail, expand] = useState(false)
  const [result, show] = useState<Report | 'failed'>()
  const [revision, reload] = useState(0)
  useEffect(() => {
    let stale = false
    async function load() {
      try {
        const { data, response } = await api.GET('/v1/admin/dashboard', {
          params: { query: { days } },
          signal: AbortSignal.timeout(10000),
        })
        if (stale) return
        if (response.status === 401 || response.status === 403) return recheck()
        show(data ?? 'failed')
      } catch {
        if (!stale) show('failed')
      }
    }
    void load()
    return () => {
      stale = true
    }
  }, [days, revision])
  function go(next: boolean) {
    expand(next)
    window.scrollTo(0, 0)
  }
  function refresh() {
    show(undefined)
    reload((n) => n + 1)
  }
  const title = t('Dashboard', '运营概览')
  const report = result === 'failed' ? undefined : result
  return (
    <main lang={lang} className={ui.workspace + ' ' + css.dashboard}>
      <WorkspaceNav
        {...props}
        dashboard
        back={() => {
          go(false)
          refresh()
        }}
        reset={refresh}
      />
      <div>
        <header className="row">
          <div>
            {t('Admin', '管理')}　/　<b>{title}</b>
          </div>
          <div>
            {report && stamp(report.asOf, true) + ' UTC '} {language}
            <button onClick={logout}>{t('Sign out', '退出登录')}</button>
          </div>
        </header>
        <div className={detail ? ui.content + ' ' + css.detail : ui.content}>
          {result === 'failed' ? (
            <div role="alert">
              {t('Unable to load dashboard.', '运营概览加载失败。')}{' '}
              <button onClick={refresh}>{t('Retry', '重试')}</button>
            </div>
          ) : !report ? (
            t('Please wait…', '请稍候…')
          ) : (
            <ReportView
              {...props}
              report={report}
              detail={detail}
              go={go}
              days={days}
              select={(value) => {
                if (value !== days) {
                  show(undefined)
                  period(value)
                }
              }}
            />
          )}
        </div>
      </div>
    </main>
  )
}

function ReportView({
  report: r,
  detail,
  days,
  select,
  go,
  t,
  lang,
  navigate,
}: Props & {
  report: Report
  detail: boolean
  days: Days
  select: (value: Days) => void
  go: (detail: boolean) => void
}) {
  const { processing: p, activity: a, saves: s, cohort: c, scan } = r
  const budgetDay = r.trend.at(-1)!
  const mean = p.seconds === null ? '—' : p.seconds.toFixed(1) + t(' s', ' 秒')
  const date = (day: string) =>
    new Date(day).toLocaleDateString(lang, { timeZone: 'UTC', month: 'short', day: 'numeric' })
  const period = (['7', '30'] as const).map((value) => (
    <button key={value} aria-pressed={days === value} onClick={() => select(value)}>
      {value}
      {t(' days', ' 天')}
    </button>
  ))
  const top = r.top.slice(0, detail ? 10 : 3).map((item, i) => (
    <div key={item.id}>
      <span>
        {i + 1} · {(lang === 'en' ? item.en : item.zh) ?? item.id}
      </span>
      <b>{item.players}</b>
    </div>
  ))
  const noData = t('No saves in this period.', '本期暂无入鉴。')
  const heading = (
    <div className="row">
      <div>
        <h1>{detail ? t('Trends & top species', '趋势与热门物种') : t('Dashboard', '运营概览')}</h1>
        <p>
          {detail
            ? t('UTC · Through ', 'UTC · 截止 ') + date(r.day) + ' ' + clock(r.asOf)
            : t('Today through ', '今日截至 ') +
              clock(r.asOf) +
              t(
                ' UTC · Background saves are excluded from active users.',
                ' UTC · 自动入鉴不计入活跃人数。',
              )}
        </p>
      </div>
      <button className={ui.secondary} onClick={() => go(!detail)}>
        {detail ? t('Back to overview', '返回概览') : t('Trends & top 10', '趋势与前十')}
      </button>
    </div>
  )
  if (detail)
    return (
      <>
        {heading}
        <Trends report={r} t={t} period={period} top={top} date={date} mean={mean} noData={noData} />
      </>
    )
  const unsettled = t('Unsettled', '未结算')
  const pending = scan.unknownCalls > 0 || scan.reserved > 0
  const spend =
    budgetDay.settled === null
      ? unsettled
      : money(budgetDay.settled) + (pending ? ' · ' + unsettled : '')
  const conversion: [string, number][] = [
    [t('Manual save', '手动入鉴'), c.manual],
    [t('Auto-save', '自动入鉴'), c.automatic],
    [t('Discarded', '已丢弃'), c.discarded],
    [t('Pending', '待收藏'), c.pending],
  ]
  if (c.cancelled) conversion.push([t('Account deleted', '账号已注销'), c.cancelled])
  const alert = scan.alerts.toSorted((a, b) => b.threshold - a.threshold)[0]
  const unit = (n: number) => unitCost(scan, n, t)
  return (
    <>
      {heading}
      <div className={css.metrics}>
        <section>
          {t('Registered players', '累计注册')}
          <strong>{r.registered.toLocaleString('en-US')}</strong>
          <small>
            +{budgetDay.players}
            {t(' today · ', ' 今日新增 · ')}
            {a.dau}
            {t(' active today', ' 今日活跃')}
          </small>
        </section>
        <section>
          {t('Scans today', '今日扫描')}
          <strong>{p.received}</strong>
          <small>
            {pct(p.identified, p.finished)}
            {t(' identified · ', ' 识别成功 · ')}
            {pct(p.generated, p.finished)}
            {t(' card success', ' 成卡成功')}
          </small>
        </section>
        <section>
          {t('Saved today', '今日入鉴')}
          <strong>{s.todayManual + s.todayAutomatic}</strong>
          <small>
            {s.todayManual}
            {t(' manual · ', ' 手动 · ')}
            {s.todayAutomatic}
            {t(' automatic', ' 自动')}
          </small>
        </section>
        <section>
          {t('Model spend', '扫描模型费用')}
          <strong>{spend}</strong>
          <small>
            {money(scan.available)}
            {t(' available · ', ' 可用 · ')}
            {money(scan.limitMicros)}
            {t(' cap', ' 上限')}
          </small>
        </section>
      </div>
      <div className={css.split}>
        <section>
          <h2>{t('Scans over time', '扫描趋势')}</h2>
          <Chart trend={r.trend} field="scans" date={date} t={t} overview />
          <div className={css.period}>
            {period}
            {t('Mean processing time ', '今日平均耗时 ')}
            {mean}
          </div>
        </section>
        <section>
          <h2>
            {c.made}
            {t(' cards made · ', ' 张今日成卡 · ')}
            {pct(c.manual + c.automatic, c.made)}
            {t(' saved', ' 入鉴')}
          </h2>
          <div className={css.bar}>
            {conversion.map(([key, n]) => (
              <span key={key} style={{ flex: n }} />
            ))}
          </div>
          <div className={ui.lines}>
            {conversion.map(([label, n]) => (
              <div key={label}>
                <span className={css.legend}>
                  {label} · {n}
                </span>
                <b>{pct(n, c.made)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className={css.triple}>
        <section>
          <h2>{t('Top species', '热门物种')}</h2>
          <div className={ui.lines}>{top.length ? top : noData}</div>
          <button onClick={() => go(true)}>{t('View top 10 →', '查看前十 →')}</button>
        </section>
        <section>
          <h2>{t('Needs attention', '需要关注')}</h2>
          <button className="note warn" onClick={() => navigate('budgets')}>
            {scan.limited
              ? t('New scans paused', '新扫描已暂停')
              : alert
                ? alert.threshold +
                  '% ' +
                  (alert.sentAt
                    ? t('budget alert sent at ', '预算预警已发送 ') + clock(alert.sentAt) + ' UTC'
                    : t('budget alert', '预算预警'))
                : t('Scan budget', '扫描预算') + ' · ' + money(scan.available)}
          </button>
          <div className={ui.lines}>
            <div>
              <button onClick={() => navigate('scans')}>{t('Scan checks', '扫描异常')}</button>
              <b>{p.exceptions}</b>
            </div>
            <div>
              <button
                title={r.latestFeedback ? stamp(r.latestFeedback) + ' UTC' : undefined}
                onClick={() => navigate('feedback')}
              >
                {t('Latest feedback', '最近反馈')}
              </button>
              <b>
                {r.feedback}
                {t(' today', ' 条今日反馈')}
              </b>
            </div>
          </div>
        </section>
        <section>
          <h2>{t('Player activity', '玩家活跃')}</h2>
          <div className={ui.lines}>
            <div>
              {t('Monthly active', '近 30 天活跃')}
              <b>{a.mau.toLocaleString('en-US')}</b>
            </div>
            <div>
              {t('Next-day return', '次日留存')}
              <b title={a.returned + ' / ' + r.yesterday}>{pct(a.returned, r.yesterday)}</b>
            </div>
            <div>
              {t('All-time saves', '累计入鉴')}
              <b>{s.total.toLocaleString('en-US')}</b>
            </div>
            <div>
              {t('Cost per card', '单张成卡成本')}
              <b>{unit(scan.cards)}</b>
            </div>
          </div>
        </section>
      </div>
      <div className={css.triple}>
        <Breakdown
          title={t('All-time saves', '累计入鉴')}
          rows={[
            [t('Manual', '手动入鉴'), s.manual],
            [t('Automatic', '自动入鉴'), s.automatic],
            [t('Currently held', '现持有'), s.held],
          ]}
        />
        <Breakdown
          title={t('Today · Scan costs', '今日 · 扫描成本')}
          rows={[
            [t('Per scan', '每次扫描'), unit(scan.scans)],
            [t('Per manual save', '每次手动入鉴'), unit(scan.manual)],
            [t('Unsettled calls', '待核对调用'), scan.unknownCalls],
          ]}
        />
        <Breakdown
          title={t('Catalog production', '目录制作')}
          rows={[
            [
              t('Settled', '已用'),
              r.catalog.unknownCalls && !r.catalog.settled ? unsettled : money(r.catalog.settled),
            ],
            [t('Unsettled calls', '待核对调用'), r.catalog.unknownCalls],
            [t('Available', '可用'), money(r.catalog.available)],
          ]}
        >
          <button onClick={() => navigate('budgets')}>
            {r.catalog.limited
              ? t('Production paused', '制作已暂停')
              : r.catalog.alerts.length
                ? t('Budget alert', '预算预警')
                : t('Usage details', '用量明细')}
          </button>
        </Breakdown>
      </div>
    </>
  )
}

function Breakdown({
  title,
  rows,
  children,
}: {
  title: string
  rows: [string, string | number][]
  children?: React.ReactNode
}) {
  return (
    <section>
      <h2>{title}</h2>
      <div className={ui.lines}>
        {rows.map(([label, value]) => (
          <div key={label}>
            {label}
            <b>{value}</b>
          </div>
        ))}
      </div>
      {children}
    </section>
  )
}

function Trends({
  report: r,
  t,
  period,
  top,
  date,
  mean,
  noData,
}: {
  report: Report
  t: Props['t']
  period: React.ReactNode
  top: React.ReactNode[]
  date: (value: string) => string
  mean: string
  noData: string
}) {
  const p = r.processing
  const rates = [
    [t('Identified', '识别成功'), p.identified, p.finished],
    [t('Cards generated', '成卡成功'), p.generated, p.finished],
    [t('Illustrations', '生图成功'), p.illustrated, p.illustrations],
  ] as const
  return (
    <>
      <div className={css.period}>
        {period}
        {date(r.firstDay)} – {date(r.day)}
      </div>
      <div className={css.triple}>
        {(['players', 'scans', 'settled'] as const).map((key, i) => (
          <section key={key}>
            <h2>
              {
                [
                  t('New players', '新增玩家'),
                  t('Scans received', '扫描接收'),
                  t('Scan cost · USD', '扫描费用 · 美元'),
                ][i]
              }
            </h2>
            <Chart trend={r.trend} field={key} date={date} t={t} />
          </section>
        ))}
      </div>
      <div className={css.split}>
        <section>
          <h2>{t('Most collected · Unique players', '热门物种 · 期内去重入鉴玩家')}</h2>
          {top.length ? (
            <div className={css.ranks}>
              <div className={ui.lines}>{top.slice(0, 5)}</div>
              <div className={ui.lines}>{top.slice(5)}</div>
            </div>
          ) : (
            noData
          )}
        </section>
        <div className={ui.stack}>
          <section>
            <h2>{t('Today · Processing', '今日 · 按接收时间')}</h2>
            <div className={ui.lines}>
              <div>
                {t('Scans received', '扫描接收')}
                <b>{p.received}</b>
              </div>
              <div>
                {t('Finished scans', '已结束扫描')}
                <b>{p.finished}</b>
              </div>
              {rates.map(([label, n, d]) => (
                <div key={label}>
                  {label} · {n} / {d}
                  <b>{pct(n, d)}</b>
                </div>
              ))}
              <div>
                {t('Mean time', '平均耗时')}
                <b>{mean}</b>
              </div>
            </div>
          </section>
          <div className="note">
            {t(
              'Retries count toward costs, never toward scans. Pending outcomes are excluded from success rates.',
              '重试计入费用，扫描次数不重复计算。未结束任务不计入成功率。',
            )}
          </div>
        </div>
      </div>
    </>
  )
}
