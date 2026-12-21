import { money } from '../budgets'
import { stamp } from '../../_lib/stamp'
import { Icon } from './icon'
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

export function Overview({ r, t, lang, go, navigate }: Context & { go: (page: ReportView) => void }) {
  const { processing: p, saves: s, activity: a, scan } = r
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
        <b>{change === null ? '—' : (change > 0 ? '+' : '') + change + '%'}</b>
      </span>
    )
  }
  const pending = scan.unknownCalls > 0 || scan.reserved > 0
  const used = pending && !scan.settled ? '—' : pct(scan.settled, scan.limitMicros)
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
      <div className={css.pair}>
        <Trend r={r} t={t} lang={lang} page={{ view: 'players', field: 'players' }} open={openPlayers} />
        <Trend r={r} t={t} lang={lang} page={{ view: 'scans', field: 'scans' }} open={openScans} />
      </div>
      <div className={css.summaries}>
        <ReturnRate r={r} t={t} open={openPlayers} />
        <Outcomes r={r} t={t} open={openSaves} />
        <Ranking r={r} t={t} lang={lang} open={openSaves} />
      </div>
      <div className={css.actions}>
        <button onClick={() => go({ view: 'cost', field: 'settled' })}>
          <Icon name={scan.alerts.length || scan.limited ? 'alert' : 'wallet'} />
          <span>
            <b>
              {t('Scan budget used', '扫描预算已用')} {used}
            </b>
            {pending && ' · ' + t('Unsettled', '未结算')}
            {' · '}
            {t('Available', '剩余')} {money(scan.available)}
          </span>
        </button>
        <button onClick={() => navigate('scans')}>
          {t('Scan checks', '扫描异常')} <b>{count(p.exceptions)}</b>
        </button>
        <button onClick={() => navigate('feedback')}>
          <span>
            {t('Feedback today', '今日反馈')} {count(r.feedback)}
            {r.latestFeedback && (
              <small>
                {t('Latest', '最近反馈')} {stamp(r.latestFeedback, true)} UTC
              </small>
            )}
          </span>
        </button>
      </div>
    </>
  )
}
