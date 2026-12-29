import {
  type Context,
  type ReportView,
  count,
  pct,
  percent,
  Kpi,
  Heading,
  Outcomes,
  Ranking,
  ReturnRate,
} from './metrics'
import { useState } from 'react'
import { Chart } from './chart'
import css from './dashboard.module.css'

export function Overview({
  r,
  t,
  lang,
  go,
}: Omit<Context, 'navigate'> & { go: (page: ReportView) => void }) {
  const [selected, select] = useState<number>()
  const day = selected === undefined ? undefined : r.trend[selected]
  const date = (value: string) =>
    new Date(value).toLocaleDateString(lang, { timeZone: 'UTC', month: 'short', day: 'numeric' })
  const linked = { selected, select }
  const { processing: p, saves: s, activity: a } = r
  const players = r.trend.at(-1)!.players
  const saves = s.todayManual + s.todayAutomatic
  const growth = r.growth.previous
  const openPlayers = () => go({ view: 'players', field: 'players' })
  const openScans = () => go({ view: 'scans', field: 'scans' })
  const openSaves = () => go({ view: 'saves' })
  function delta(n: number, yesterday: number | null) {
    const change = yesterday ? percent(n - yesterday, yesterday) : null
    return (
      <span className={css.delta}>
        <span className="sr-only">{t('vs same time yesterday', '较昨日同期')}</span>
        <b data-direction={change === null ? 'none' : change > 0 ? 'up' : change < 0 ? 'down' : 'even'}>
          {change === null ? '—' : (change > 0 ? '+' : '') + change + '%'}
        </b>
      </span>
    )
  }
  return (
    <>
      <div className={css.kpis}>
        <Kpi
          change={delta(players, growth.players)}
          icon="new"
          title={t('New today', '今日新增')}
          value={players}
          unit={t('', '人')}
          open={openPlayers}
        >
          {t('Registered players', '累计注册')} {count(r.registered)}
        </Kpi>
        <Kpi
          change={delta(a.dau, growth.active)}
          icon="active"
          title={t('Active today', '今日活跃')}
          value={a.dau}
          unit={t('', '人')}
          open={() => go({ view: 'players', field: 'active' })}
        >
          {t('Active in 30 days', '近 30 天活跃')} {count(a.mau)}
        </Kpi>
        <Kpi
          change={delta(p.received, growth.scans)}
          icon="scan"
          title={t('Scans today', '今日扫描')}
          value={p.received}
          unit={t('', '次')}
          open={openScans}
        >
          {t('Card success', '成卡成功率')} {pct(p.generated, p.finished)}
        </Kpi>
        <Kpi
          change={delta(saves, growth.saves)}
          icon="book"
          title={t('Saved today', '今日入鉴')}
          value={saves}
          unit={t('', '张')}
          open={openSaves}
        >
          {count(s.todayManual)}
          {t(' manual · ', ' 手动 · ')}
          {count(s.todayAutomatic)}
          {t(' automatic', ' 自动')}
        </Kpi>
      </div>
      <small className={css.comparison}>
        {t('Changes vs same time yesterday', '变化幅度均与昨日同期比较')}
      </small>
      <div className={css.insights}>
        <section className={css.trends}>
          <div className={css.line}>
            <h2>{t('7-day trends', '近 7 天趋势')}</h2>
            <small>{t('Today in progress', '今日尚未结束')}</small>
          </div>
          {(['scans', 'players'] as const).map((field) => {
            const scan = field === 'scans'
            return (
              <div key={field} className={css.plot}>
                <Heading
                  icon={scan ? 'trend' : 'bars'}
                  title={scan ? t('Scans received', '扫描次数') : t('New players', '新增玩家')}
                  open={scan ? openScans : openPlayers}
                />
                <b>
                  {count(r.trend.reduce((sum, row) => sum + row[field], 0))}
                  {t('', scan ? ' 次' : ' 人')}
                </b>
                <Chart trend={r.trend} field={field} date={date} t={t} linked={linked} />
              </div>
            )
          })}
          <div className={css.dates}>
            {r.trend.map((row, i) => (
              <button
                key={row.day}
                aria-label={date(row.day)}
                aria-pressed={selected === i}
                onClick={() => select(i)}
                onFocus={() => select(i)}
              >
                {i === r.trend.length - 1
                  ? t('Today', '今天')
                  : i
                    ? row.day.slice(-2)
                    : row.day.slice(5).replace('-', '/')}
              </button>
            ))}
          </div>
          <small aria-live="polite">
            {day
              ? date(day.day) +
                ' · ' +
                count(day.scans) +
                t(' scans · ', ' 次扫描 · ') +
                count(day.players) +
                t(' new players', ' 人新增')
              : t('Select a date to compare both charts', '选择日期，对照扫描和新增人数')}
          </small>
          <ReturnRate r={r} t={t} open={openPlayers} />
        </section>
        <Outcomes r={r} t={t} open={openSaves} />
        <Ranking r={r} t={t} lang={lang} open={openSaves} />
      </div>
    </>
  )
}
