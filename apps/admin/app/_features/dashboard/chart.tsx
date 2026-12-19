import type { components } from '@darwindex/contracts/admin'
import { money } from '../budgets'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import css from './dashboard.module.css'

export function Chart({
  trend,
  field,
  date,
  t,
  overview,
}: {
  trend: components['schemas']['Dashboard']['trend']
  field: 'players' | 'scans' | 'settled'
  date: (value: string) => string
  t: WorkspaceProps['t']
  overview?: boolean
}) {
  const values = trend.map((d) => d[field])
  const cost = field === 'settled'
  const pending = cost && trend.some((d) => d.unknown || d.reserved)
  const total = values.reduce<number>((sum, v) => sum + (v ?? 0), 0)
  const max = Math.max(1, ...values.map((n) => n ?? 0))
  const scale = 10 ** Math.max(0, Math.floor(Math.log10(max / 3)))
  const ceiling = overview ? Math.ceil(max / (3 * scale)) * 3 * scale : max
  const last = trend.at(-1)!
  const format = (n: number | null) => (cost ? money(n) : String(n))
  const x = (i: number) => (300 * i) / (trend.length - 1)
  const point = (n: number, i: number) => x(i) + ',' + (112 - (104 * n) / ceiling)
  const line = values
    .map((v, i) => (v === null ? '' : (values[i - 1] == null ? 'M' : 'L') + point(v, i)))
    .join(' ')
  const label = trend.map(
    (d, i) =>
      d.day +
      ' · ' +
      format(values[i]!) +
      (cost && (d.unknown || d.reserved) ? ' ' + t('Unsettled', '未结算') : ''),
  )
  return (
    <div
      className={overview ? css.large : css.chart}
      style={{
        color: overview
          ? 'var(--primary-top)'
          : cost
            ? 'var(--gold)'
            : field === 'scans'
              ? 'var(--info)'
              : 'var(--primary-top)',
      }}
    >
      {!overview && (
        <strong>
          {values.every((n) => n === null) ? '—' : format(total)}{' '}
          {pending && <small>{t('Unsettled', '未结算')}</small>}
        </strong>
      )}
      {overview && (
        <div className={css.axis}>
          {[3, 2, 1, 0].map((n) => (
            <span key={n}>{Math.round((n * ceiling) / 3)}</span>
          ))}
        </div>
      )}
      <svg viewBox="0 0 300 120" preserveAspectRatio="none" role="img" aria-label={label.join(', ')}>
        {[0, 1, 2, 3].map((n) => (
          <path
            key={n}
            d={'M0 ' + (112 - (104 * n) / 3) + 'h300'}
            stroke="var(--raised)"
            strokeDasharray={overview ? '2 2' : undefined}
          />
        ))}
        {overview && (
          <>
            <defs>
              <linearGradient id="fill" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".55" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <path d={line + ' L300 112 H0 Z'} fill="url(#fill)" />
          </>
        )}
        <path
          d={line}
          stroke="currentColor"
          fill="none"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
        {values.map((n, i) => (
          <g key={i}>
            {n !== null && (overview || (values[i - 1] == null && values[i + 1] == null)) && (
              <ellipse
                cx={x(i)}
                cy={112 - (104 * n) / ceiling}
                rx="2"
                ry="3.4"
                fill="currentColor"
                stroke="var(--ink)"
                strokeWidth=".5"
              />
            )}
            <rect
              x={x(i) - 150 / (values.length - 1)}
              width={300 / (values.length - 1)}
              height="120"
              fill="transparent"
            >
              <title>{label[i]}</title>
            </rect>
          </g>
        ))}
      </svg>
      <small>
        {overview && trend.length === 7 ? (
          trend.map((d, i) => <span key={d.day}>{i ? d.day.slice(-2) : date(d.day)}</span>)
        ) : (
          <>
            <span>{date(trend[0]!.day)}</span>
            <span>
              {date(last.day)} · {format(last[field])}
            </span>
          </>
        )}
      </small>
    </div>
  )
}
