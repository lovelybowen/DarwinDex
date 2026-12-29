import { Table, TableBody, TableHeader, TableHead, TableRow, TableCell } from '../../_ui/base/table'
import type { ComponentProps, ReactNode } from 'react'
import type { components } from '@darwindex/contracts/admin'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { stamp } from '../../_lib/stamp'
import { Icon } from './icon'
import css from './dashboard.module.css'

export type DashboardData = components['schemas']['GrowthDashboard']
export type Context = Pick<WorkspaceProps, 'lang' | 't' | 'navigate'> & { r: DashboardData }
export type ReportView =
  | { view: 'players'; field: 'players' | 'active' | 'first' | 'retention' }
  | { view: 'scans'; field: 'scans' | 'average' }
  | { view: 'cost'; field: 'settled' }
  | { view: 'saves' }
export type Destination = ReportView | { view: 'home' }

export const count = (n: number | null) => (n == null ? '—' : n.toLocaleString('en-US'))
export function percent(n: number | null, d: number | null) {
  return n == null || !d ? null : Number(((100 * n) / d).toFixed(1))
}
export function pct(n: number | null, d: number | null) {
  const value = percent(n, d)
  return value === null ? '—' : value + '%'
}
type Label = { icon: ComponentProps<typeof Icon>['name']; title: string; open?: () => void }
export function Kpi({
  icon,
  title,
  value,
  unit,
  change,
  open,
  children,
}: Label & {
  value: string | number
  unit?: string
  change?: ReactNode
  children: ReactNode
}) {
  const Tag = open ? 'button' : 'div'
  return (
    <Tag className={css.kpi} onClick={open}>
      <span className={css.name} data-icon={icon}>
        <Icon name={icon} />
        {title}
      </span>
      <span className={css.amount}>
        <strong>
          {typeof value === 'number' ? count(value) : value}
          {unit && <span>{unit}</span>}
        </strong>
        {change}
      </span>
      <small>{children}</small>
    </Tag>
  )
}
export function Heading({ icon, title, open }: Label) {
  const label = (
    <span className={css.name} data-icon={icon}>
      <Icon name={icon} />
      {title}
    </span>
  )
  return <h2>{open ? <button onClick={open}>{label}</button> : label}</h2>
}

export function BudgetAlerts({ r, t, navigate }: Omit<Context, 'lang'>) {
  const labels = [t('Scan budget', '扫描预算'), t('Catalog budget', '目录预算')]
  const paused = [
    t('New scans paused', '新扫描已暂停'),
    t('Catalog production paused', '目录制作已暂停'),
  ]
  const notices = [r.scan, r.catalog].map((budget, i) => {
    const alert = budget.alerts.toSorted((a, b) => b.threshold - a.threshold)[0]
    if (!budget.limited && !alert) return null
    return (
      <button key={i} onClick={() => navigate('budgets')}>
        <Icon name="alert" />
        <span>
          {budget.limited ? paused[i] : labels[i]}
          {alert && (
            <>
              {' '}
              · {alert.threshold}% {t('budget alert', '预算预警')} ·{' '}
              {alert.sentAt
                ? t('Sent ', '已发送 ') + stamp(alert.sentAt) + ' UTC'
                : alert.claimed
                  ? t('Delivery unconfirmed', '发送待核对')
                  : t('Queued', '等待发送')}
            </>
          )}
        </span>
      </button>
    )
  })
  return notices.some(Boolean) && <div className={css.alerts}>{notices}</div>
}

type Summary = Pick<Context, 't' | 'r'> & { open?: () => void }

export function ReturnRate({ r, t, open }: Summary) {
  const returned = r.activity.returned
  return (
    <div className={css.returns}>
      <Heading icon="back" title={t('Next-day return', '次日留存')} open={open} />
      <small>
        {r.yesterday
          ? t('Returned / new yesterday', '回访 / 昨日新增') +
            ' ' +
            count(returned) +
            ' / ' +
            count(r.yesterday)
          : t('No new players yesterday', '昨日无新增，留存率暂不可算')}
      </small>
      <b>{pct(returned, r.yesterday)}</b>
    </div>
  )
}

export function Outcomes({ r: { cohort: c, saves }, t, open }: Summary) {
  const rows: [string, number][] = [
    [t('Manual', '手动'), c.manual],
    [t('Auto', '自动'), c.automatic],
    [t('Discarded', '丢弃'), c.discarded],
    [t('Pending', '待收藏'), c.pending],
  ]
  if (c.cancelled) rows.push([t('Account deleted', '账号已注销'), c.cancelled])
  const saved = c.manual + c.automatic
  const earlier = saves.todayManual + saves.todayAutomatic - saved
  let cursor = 0
  const stops = c.made
    ? rows.map(([, n], i) => {
        const start = cursor
        cursor += n
        const color = ['accent', 'teal', 'orange', 'blue', 'muted'][i]
        return (
          'var(--admin-' + color + ') ' + (100 * start) / c.made + '% ' + (100 * cursor) / c.made + '%'
        )
      })
    : []
  return (
    <section>
      <Heading icon="pie" title={t('Outcomes of cards made today', '今日成卡去向')} open={open} />
      <div className={open ? css.distribution : css.outcomeReport}>
        {open ? (
          <div
            className={css.donut}
            aria-hidden
            style={{ background: c.made ? 'conic-gradient(' + stops.join(',') + ')' : undefined }}
          >
            <b>
              {count(c.made)}
              <small>{t('Cards', '成卡数')}</small>
            </b>
          </div>
        ) : (
          <div className={css.track} aria-hidden>
            {rows.map(([label, n]) => (
              <i key={label} style={{ flex: n }} />
            ))}
          </div>
        )}
        {open ? (
          <div className={css.key}>
            {rows.map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <span>
                  {count(n)}
                  {t(' cards', ' 张')}
                </span>
                <b>{pct(n, c.made)}</b>
              </div>
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t('Outcome', '去向')}</TableHead>
                <TableHead scope="col">{t('Cards', '张数')}</TableHead>
                <TableHead scope="col">{t('Share', '占比')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(([label, n]) => (
                <TableRow key={label}>
                  <TableHead scope="row">
                    <span className={css.outcomeLabel}>{label}</span>
                  </TableHead>
                  <TableCell>{count(n)}</TableCell>
                  <TableCell>
                    <b>{pct(n, c.made)}</b>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <div className={css.line}>
        <b>{t('Saved from this batch', '本批已入鉴')}</b>
        <span>
          {count(saved)} / {count(c.made)}
        </span>
        <b>{pct(saved, c.made)}</b>
      </div>
      {earlier > 0 && (
        <small>
          {t('Saved today from earlier batches: ', '今日入鉴另含此前生成的卡片 ') +
            count(earlier) +
            t('', ' 张')}
        </small>
      )}
    </section>
  )
}

export function Ranking({ r, lang, t, open }: Summary & Pick<Context, 'lang'>) {
  const days = r.trend.length
  return (
    <section>
      <Heading
        icon="paw"
        open={open}
        title={
          open
            ? t('Top species · 7 days', '近 7 天热门物种')
            : t('Top 10 species · ', '热门物种前十 · ') +
              days +
              t(' days · Unique players', ' 天 · 去重人数')
        }
      />
      {!open && r.top.length ? (
        <Table className={css.topTable}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">#</TableHead>
              <TableHead scope="col">{t('Species', '物种')}</TableHead>
              <TableHead scope="col">{t('Unique players', '入鉴人数')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.top.slice(0, 10).map((item, i) => (
              <TableRow key={item.id}>
                <TableCell>{i + 1}</TableCell>
                <TableHead scope="row">{(lang === 'en' ? item.en : item.zh) ?? item.id}</TableHead>
                <TableCell>
                  <span className={css.rankBar}>
                    <i style={{ width: pct(item.players, r.top[0]!.players) }} />
                  </span>
                  <b>{count(item.players)}</b>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : r.top.length ? (
        <div className={css.species}>
          {r.top.slice(0, 3).map((item, i) => {
            const name = (lang === 'en' ? item.en : item.zh) ?? item.id
            return (
              <div key={item.id}>
                <span>{i + 1}</span>
                <span title={name}>{name}</span>
                <i style={{ width: pct(item.players, r.top[0]!.players) }} />
                <b>{count(item.players)}</b>
              </div>
            )
          })}
        </div>
      ) : (
        <p>{t('No saves in this period.', '本期暂无入鉴。')}</p>
      )}
      {open && <small>{t('Unique players per species', '按入鉴玩家去重 · 人')}</small>}
    </section>
  )
}
