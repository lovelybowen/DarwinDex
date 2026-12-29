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
  open,
  children,
}: Label & {
  value: string | number
  unit?: string
  children: ReactNode
}) {
  const Tag = open ? 'button' : 'div'
  return (
    <Tag className={css.kpi} onClick={open}>
      <span className={css.name} data-icon={icon}>
        <Icon name={icon} />
        {title}
      </span>
      <strong>
        {typeof value === 'number' ? count(value) : value}
        {unit && <span>{unit}</span>}
      </strong>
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
    <section>
      <Heading icon="back" title={t('Next-day return', '次日留存')} open={open} />
      <div className={css.returns}>
        <div
          className={css.ring}
          style={{
            background: r.yesterday
              ? 'conic-gradient(var(--admin-primary) ' +
                pct(returned, r.yesterday) +
                ', var(--admin-border) 0)'
              : undefined,
          }}
        >
          <b>{pct(returned, r.yesterday)}</b>
        </div>
        <div>
          <b>
            {count(returned)}
            {t(' returned', ' 人已回访')}
          </b>
          <small>
            {t('New yesterday', '昨日新增')} {count(r.yesterday)}
          </small>
        </div>
      </div>
    </section>
  )
}

export function Outcomes({ r: { cohort: c }, t, open }: Summary) {
  const rows: [string, number][] = [
    [t('Manual', '手动'), c.manual],
    [t('Auto', '自动'), c.automatic],
    [t('Discarded', '丢弃'), c.discarded],
    [t('Pending', '待收藏'), c.pending],
  ]
  if (c.cancelled) rows.push([t('Account deleted', '账号已注销'), c.cancelled])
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
      <Heading
        icon="pie"
        title={t('Cards made today', '今日成卡') + ' · ' + count(c.made) + t('', ' 张')}
        open={open}
      />
      <div className={open ? css.distribution : css.outcomeReport}>
        {open ? (
          <div
            className={css.donut}
            aria-hidden
            style={{ background: c.made ? 'conic-gradient(' + stops.join(',') + ')' : undefined }}
          >
            <b>{count(c.made)}</b>
          </div>
        ) : (
          <div className={css.track} aria-hidden>
            {rows.map(([label, n]) => (
              <i key={label} style={{ flex: n }} />
            ))}
          </div>
        )}
        <div className={open ? css.key : css.breakdown}>
          {rows.map(([label, n]) => (
            <div key={label}>
              <span>{label}</span>
              {!open && (
                <span>
                  {count(n)}
                  {t(' cards', ' 张')}
                </span>
              )}
              <b>{pct(n, c.made)}</b>
            </div>
          ))}
        </div>
      </div>
      {!open && (
        <div className={css.line}>
          <b>{t('Total saved', '总入鉴率')}</b>
          <span>
            {count(c.manual + c.automatic)} / {count(c.made)}
          </span>
          <b>{pct(c.manual + c.automatic, c.made)}</b>
        </div>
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
      {r.top.length ? (
        <div className={css.species}>
          {r.top.slice(0, open ? 3 : 10).map((item, i) => {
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
