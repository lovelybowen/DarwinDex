import { useId } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { money } from '../budgets'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import css from './chart.module.css'

type Day = components['schemas']['Dashboard']['trend'][number] &
  Partial<Record<'active' | 'average' | 'first' | 'retention', number | null>>

export function metricNames(t: WorkspaceProps['t']) {
  return {
    players: t('New players', '新增玩家'),
    scans: t('Scans received', '扫描次数'),
    settled: t('Scan cost · USD', '扫描费用 · 美元'),
    active: t('Active players', '活跃玩家'),
    average: t('Scans per active player', '人均扫描'),
    first: t('First-card rate', '首卡率'),
    retention: t('Day 7 retention', '第 7 日留存'),
  }
}

export function Chart({
  linked,
  trend,
  field,
  date,
  t,
}: {
  linked?: { selected?: number; select: (index: number) => void }
  trend: Day[]
  field: keyof ReturnType<typeof metricNames>
  date: (value: string) => string
  t: WorkspaceProps['t']
}) {
  const hatch = useId()
  const title = metricNames(t)[field]
  const cost = field === 'settled'
  const color = cost
    ? 'var(--admin-warning)'
    : field === 'scans' || field === 'average'
      ? 'var(--admin-accent)'
      : 'var(--admin-teal)'
  const bar = cost || field === 'players'
  const rate = field === 'first' || field === 'retention'
  const week = trend.length === 7
  const step = 100 / trend.length
  const values = trend.map((day) => day[field])
  const peak = Math.max(...values.map((v) => v ?? 0))
  const unit = cost && !peak ? 1e6 : field === 'average' ? 0.01 : 1
  const scale = Math.max(unit, 10 ** Math.floor(Math.log10(peak / 3)))
  const interval = rate ? 25 : Math.max(1, Math.ceil(peak / (3 * scale))) * scale
  const divisions = rate ? 4 : 3
  const ceiling = interval * divisions
  const ticks = Array.from({ length: divisions + 1 }, (_, i) => i * interval)
  const x = (i: number) => (i + 0.5) * step + '%'
  const y = (v: number) => 100 - (100 * v) / ceiling + '%'
  const format = (v: number) =>
    cost
      ? money(v).slice(1)
      : v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + (rate ? '%' : '')
  const points = trend.map((day, i) => {
    const v = values[i]
    const today = i === trend.length - 1
    const pending = cost && (day.unknown > 0 || day.reserved > 0 || v === null)
    const value = v == null ? (pending ? '…' : '—') : format(v) + (pending ? '…' : '')
    const label = [
      date(day.day),
      v == null ? (pending ? '' : t('No data', '暂无数据')) : cost ? money(v) : value,
      pending && t('Unsettled', '未结算'),
      today && t('Today so far', '今日尚未结束'),
    ]
      .filter(Boolean)
      .join(' · ')
    const caption = week && value.length <= 6 ? value : pending ? '…' : null
    return { v, today, caption, label, day: day.day }
  })

  return (
    <figure className={css.chart} style={{ color }}>
      <span className={css.axis} aria-hidden>
        {ticks.map((tick) => (
          <span key={tick}>{format(tick)}</span>
        ))}
      </span>
      <svg role="img" aria-label={[title, ...points.map((p) => p.label)].join(', ')}>
        {bar && (
          <pattern
            id={hatch}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(40)"
          >
            <rect width="6" height="6" fill="currentColor" opacity=".42" />
            <rect width="3" height="6" fill="currentColor" />
          </pattern>
        )}
        {ticks.map((tick) => (
          <line
            key={tick}
            y1={y(tick)}
            y2={y(tick)}
            x2="100%"
            stroke="var(--admin-input)"
            strokeDasharray="3 3"
          />
        ))}
        {field === 'scans' && week && (
          <g>
            <defs>
              <linearGradient id={hatch} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".24" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <rect
              width="100%"
              height="100%"
              fill={'url(#' + hatch + ')'}
              style={{
                clipPath:
                  'polygon(' +
                  [
                    x(0) + ' 100%',
                    ...trend.map((row, i) => x(i) + ' ' + y(row.scans)),
                    x(trend.length - 1) + ' 100%',
                  ].join(',') +
                  ')',
              }}
            />
          </g>
        )}
        {points.map(({ v, today, caption, label, day }, i) => {
          const prior = values[i - 1]
          const showDate = !linked && (week || today || [0, 7, 14, 21].includes(i))
          const short = today
            ? t('Today', '今天')
            : i && week
              ? day.slice(-2)
              : day.slice(5).replace('-', '/')
          return (
            <g
              key={day}
              data-selected={linked ? linked.selected === i : undefined}
              onPointerEnter={linked ? () => linked.select(i) : undefined}
              onClick={linked ? () => linked.select(i) : undefined}
            >
              {linked?.selected === i && (
                <rect
                  x={i * step + '%'}
                  width={step + '%'}
                  height="100%"
                  fill="currentColor"
                  opacity=".09"
                />
              )}
              <title>{label}</title>
              {v != null &&
                (bar ? (
                  <rect
                    x={(i + 0.2) * step + '%'}
                    y={y(v)}
                    width={step * 0.6 + '%'}
                    height={(100 * v) / ceiling + '%'}
                    rx="2"
                    fill={today ? 'url(#' + hatch + ')' : 'currentColor'}
                  />
                ) : (
                  <>
                    {prior != null && (
                      <line
                        x1={x(i - 1)}
                        x2={x(i)}
                        y1={y(prior)}
                        y2={y(v)}
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeDasharray={today ? '4 4' : undefined}
                      />
                    )}
                    <circle
                      cx={x(i)}
                      cy={y(v)}
                      r={week ? 4 : 2.6}
                      fill={today ? 'var(--ink)' : 'currentColor'}
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </>
                ))}
              {caption && (
                <text className={css.value} x={x(i)} y={y(v ?? 0)} dy="-9" data-size={caption.length}>
                  {caption}
                </text>
              )}
              {showDate && (
                <text
                  x={!i ? '0%' : today ? '100%' : x(i)}
                  y="100%"
                  dy="1.1em"
                  textAnchor={!i ? 'start' : today ? 'end' : 'middle'}
                  data-inner={!!i && !today && i % 2 === 1}
                >
                  {short}
                </text>
              )}
              <rect x={i * step + '%'} width={step + '%'} height="100%" fill="transparent" />
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
