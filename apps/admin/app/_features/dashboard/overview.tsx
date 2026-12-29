import {
  type Context,
  type ReportView,
  count,
  pct,
  percent,
  Kpi,
  Outcomes,
  Ranking,
  ReturnRate,
} from './metrics'
import { Trend } from './trend'
import css from './dashboard.module.css'

export function Overview({
  r,
  t,
  lang,
  go,
}: Omit<Context, 'navigate'> & { go: (page: ReportView) => void }) {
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
        {t('vs same time yesterday', '较昨日同期')}{' '}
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
          icon="new"
          title={t('New today', '今日新增')}
          value={players}
          unit={t('', '人')}
          open={openPlayers}
        >
          {t('Registered players', '累计注册')} {count(r.registered)}
          {delta(players, growth.players)}
        </Kpi>
        <Kpi
          icon="active"
          title={t('Active today', '今日活跃')}
          value={a.dau}
          unit={t('', '人')}
          open={() => go({ view: 'players', field: 'active' })}
        >
          {t('Active in 30 days', '近 30 天活跃')} {count(a.mau)}
          {delta(a.dau, growth.active)}
        </Kpi>
        <Kpi
          icon="scan"
          title={t('Scans today', '今日扫描')}
          value={p.received}
          unit={t('', '次')}
          open={openScans}
        >
          {t('Card success', '成卡成功率')} {pct(p.generated, p.finished)}
          {delta(p.received, growth.scans)}
        </Kpi>
        <Kpi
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
          {delta(saves, growth.saves)}
        </Kpi>
      </div>
      <div className={css.insights}>
        <Trend r={r} t={t} lang={lang} page={{ view: 'scans', field: 'scans' }} open={openScans} />
        <Outcomes r={r} t={t} open={openSaves} />
        <Trend r={r} t={t} lang={lang} page={{ view: 'players', field: 'players' }} open={openPlayers} />
        <ReturnRate r={r} t={t} open={openPlayers} />
        <Ranking r={r} t={t} lang={lang} open={openSaves} />
      </div>
    </>
  )
}
