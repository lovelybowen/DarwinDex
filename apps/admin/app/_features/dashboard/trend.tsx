import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { NativeSelect } from '../../_ui/base/native-select'
import { Table, TableBody, TableHeader, TableHead, TableRow, TableCell } from '../../_ui/base/table'
import { money } from '../budgets'
import { Chart, metricNames } from './chart'
import { type Context, type ReportView, Heading, count, percent } from './metrics'
import css from './dashboard.module.css'

type Graph = Exclude<ReportView, { view: 'saves' }>
type TrendProps = Pick<Context, 'r' | 't' | 'lang'> & {
  side: ReactNode
  units?: ReactNode
  page: Graph
  select: (choice: Graph) => void
}

export function Trend({ r, t, lang, page, select, side, units }: TrendProps) {
  const [recent, setRecent] = useState(true)
  const Direction = recent ? ArrowDown : ArrowUp
  const date = (day: string) =>
    new Date(day).toLocaleDateString(lang, { timeZone: 'UTC', month: 'short', day: 'numeric' })
  let registered = r.registered - r.trend.reduce((sum, row) => sum + row.players, 0)
  const trend = r.trend.map((row, i) => {
    registered += row.players
    const growth = r.growth.days[i]
    const {
      active = null,
      firstCards = null,
      returned7 = null,
      registered7 = null,
    } = growth?.day === row.day ? growth : {}
    return {
      ...row,
      registered,
      active,
      firstCards,
      returned7,
      registered7,
      average: active ? Number((row.scans / active).toFixed(2)) : null,
      first: percent(firstCards, row.players),
      retention: percent(returned7, registered7),
    }
  })
  const { field, view } = page
  const choices: Graph[] =
    view === 'players'
      ? [
          { view, field: 'players' },
          { view, field: 'active' },
          { view, field: 'first' },
          { view, field: 'retention' },
        ]
      : view === 'scans'
        ? [
            { view, field: 'scans' },
            { view, field: 'average' },
          ]
        : []
  const names = metricNames(t)
  const days = trend.length
  const unsettled = t('Unsettled', '未结算')
  const pending = trend.some((d) => d.unknown || d.reserved || d.settled === null)
  const today = trend.at(-1)!
  function summary() {
    if (field === 'players' || field === 'scans' || field === 'settled') {
      const total = trend.reduce((sum, row) => sum + (row[field] ?? 0), 0)
      const value =
        field === 'settled'
          ? money(!total && pending ? null : total) + (pending ? ' · ' + unsettled : '')
          : count(total) + t('', field === 'players' ? ' 人' : ' 次')
      return (
        <span>
          {t(days + '-day total', '近 ' + days + ' 天合计')} <b>{value}</b>
        </span>
      )
    }
    const value = today[field]
    return (
      <span>
        {t('Today', '今天')}{' '}
        <b>
          {count(value)}
          {value !== null && (field === 'first' || field === 'retention') && '%'}
        </b>
      </span>
    )
  }
  const interval = date(r.firstDay) + ' – ' + date(r.day)
  const active = names.active
  const ratio = (n: number | null, d: number | null, value: number | null) => (
    <>
      <span className={css.fraction}>
        {count(n)} / {count(d)}
      </span>
      <b className={css.rate}>{value === null ? '—' : value + '%'}</b>
    </>
  )
  return (
    <>
      <div className={css.wide}>
        <section className={css[view]}>
          <div className={css.chartHead}>
            <Heading
              icon={view === 'scans' ? 'trend' : 'bars'}
              title={
                view === 'players'
                  ? t('Player trend', '玩家趋势')
                  : view === 'scans'
                    ? t('Scan trend', '扫描趋势')
                    : names[field]
              }
            />
            {!!choices.length && (
              <label className={css.selector}>
                <span className="sr-only">{t('Trend', '趋势指标')}</span>
                <NativeSelect
                  value={field}
                  onChange={(e) => {
                    const option = choices.find((choice) => choice.field === e.target.value)
                    if (option) select(option)
                  }}
                >
                  {choices.map(({ field }) => (
                    <option key={field} value={field}>
                      {names[field]}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            )}
          </div>
          <Chart trend={trend} field={field} t={t} date={date} />
          <div className={css.caption}>
            {summary()}
            <span>{t('Today in progress', '今日尚未结束')}</span>
          </div>
        </section>
        {side}
      </div>
      {units}
      <details open className={css.details}>
        <summary>
          <b>{t('Daily details', '每日明细')}</b>
          <span>{interval}</span>
        </summary>
        <Table aria-label={t('Daily details', '每日明细')} containerClassName={css.daily}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" aria-sort={recent ? 'descending' : 'ascending'}>
                <button className="inline-flex items-center gap-2" onClick={() => setRecent(!recent)}>
                  {t('Date', '日期')} UTC <Direction size={14} />
                </button>
              </TableHead>
              {(view === 'players'
                ? [
                    names.players,
                    t('Registered players', '累计注册'),
                    active,
                    names.first,
                    names.retention,
                  ]
                : view === 'scans'
                  ? [names.scans, active, names.average]
                  : [t('Settled', '已结算'), t('Reserved', '预留'), t('Unsettled calls', '待核对调用')]
              ).map((label) => (
                <TableHead scope="col" key={label}>
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(recent ? trend.toReversed() : trend).map((row) => (
              <TableRow key={row.day} data-today={row.day === r.day}>
                <TableHead scope="row">
                  {date(row.day)}
                  {row.day === r.day && <span className={css.partial}>{t('Partial', '未完结')}</span>}
                </TableHead>
                {view === 'players' ? (
                  <>
                    <TableCell>{count(row.players)}</TableCell>
                    <TableCell>{count(row.registered)}</TableCell>
                    <TableCell>{count(row.active)}</TableCell>
                    <TableCell>{ratio(row.firstCards, row.players, row.first)}</TableCell>
                    <TableCell>{ratio(row.returned7, row.registered7, row.retention)}</TableCell>
                  </>
                ) : view === 'scans' ? (
                  <>
                    <TableCell>{count(row.scans)}</TableCell>
                    <TableCell>{count(row.active)}</TableCell>
                    <TableCell>{count(row.average)}</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell>
                      {money(row.settled)}
                      {row.unknown || row.reserved || row.settled === null ? ' · ' + unsettled : ''}
                    </TableCell>
                    <TableCell>{money(row.reserved)}</TableCell>
                    <TableCell>{count(row.unknown)}</TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </>
  )
}
