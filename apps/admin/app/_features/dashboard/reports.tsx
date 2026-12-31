import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { money, unitCost } from '../budgets'
import {
  type Context,
  type ReportView,
  type DashboardData,
  Heading,
  Kpi,
  count,
  pct,
  Ranking,
  Outcomes,
} from './metrics'
import { Trend } from './trend'
import css from './dashboard.module.css'

type Props = Context & { page: ReportView; select: (next: ReportView) => void }

export function Report({ r, t, lang, navigate, page, select }: Props) {
  const { activity: a, processing: p, cohort: c, saves: s, scan, catalog } = r
  const unit = (n: number) => unitCost(scan, n, t)
  const people = t('', '人')
  const cards = t('', '张')
  const split = (manual: number, automatic: number) =>
    count(manual) + t(' manual · ', ' 手动 · ') + count(automatic) + t(' automatic', ' 自动')
  switch (page.view) {
    case 'players': {
      const today = r.growth.days.find((row) => row.day === r.day)
      return (
        <>
          <div className={css.kpis}>
            <Kpi
              icon="users"
              title={t('Registered players', '累计注册')}
              value={r.registered}
              unit={people}
            >
              {t('All registrations', '含历史注册')}
            </Kpi>
            <Kpi
              icon="new"
              title={t('New today', '今日新增')}
              value={r.trend.at(-1)!.players}
              unit={people}
            >
              {t('First registration', '首次注册')}
            </Kpi>
            <Kpi icon="active" title={t('Active today', '今日活跃')} value={a.dau} unit={people}>
              {t('Opened the app', '主动访问')}
            </Kpi>
            <Kpi
              icon="calendar"
              title={t('Active in 30 days', '近 30 天活跃')}
              value={a.mau}
              unit={people}
            >
              {t('Unique players', '去重玩家')}
            </Kpi>
          </div>
          <Trend
            {...{ r, t, lang, page, select }}
            side={
              <section>
                <Heading icon="back" title={t('Activation & retention today', '今日首卡与留存')} />
                <Rate
                  label={t('First card', '注册当日首卡')}
                  n={today?.firstCards ?? null}
                  d={r.trend.at(-1)!.players}
                />
                <Rate label={t('Next-day return', '次日留存')} n={a.returned} d={r.yesterday} />
                <Rate
                  label={t('Day 7 retention', '第 7 日留存')}
                  n={today?.returned7 ?? null}
                  d={today?.registered7 ?? null}
                />
              </section>
            }
          />
        </>
      )
    }
    case 'scans':
      return (
        <>
          <div className={css.kpis}>
            <Kpi
              icon="scan"
              title={t('Scans received today', '今日接收')}
              value={p.received}
              unit={t('', '次')}
            >
              {t('Excludes retries', '独立扫描，重试除外')}
            </Kpi>
            <Kpi
              icon="card"
              title={t('Finished scans', '已结束扫描')}
              value={p.finished}
              unit={t('', '笔')}
            >
              {count(p.received - p.finished)}
              {t(' pending', ' 笔未结束')}
            </Kpi>
            <Kpi
              icon="clock"
              title={t('Mean time', '平均耗时')}
              value={p.seconds === null ? '—' : p.seconds.toFixed(1)}
              unit={p.seconds === null ? '' : t('s', '秒')}
            >
              {t('Finished scans only', '按已结束扫描')}
            </Kpi>
            <Kpi
              icon="alert"
              title={t('Scan checks', '扫描异常')}
              value={p.exceptions}
              unit={t('', '笔')}
              open={() => navigate('scans')}
            >
              {t('View scans', '查看扫描记录')}
            </Kpi>
          </div>
          <Trend
            {...{ r, t, lang, page, select }}
            side={
              <section>
                <Heading icon="card" title={t('Processing today', '今日处理质量')} />
                <Rate label={t('Identified', '识别成功')} n={p.identified} d={p.finished} />
                <Rate label={t('Cards generated', '成卡成功')} n={p.generated} d={p.finished} />
                <Rate label={t('Illustrations', '生图成功')} n={p.illustrated} d={p.illustrations} />
              </section>
            }
          />
        </>
      )
    case 'saves':
      return (
        <>
          <div className={css.kpis}>
            <Kpi
              icon="book"
              title={t('Saved today', '今日入鉴')}
              value={s.todayManual + s.todayAutomatic}
              unit={cards}
            >
              {split(s.todayManual, s.todayAutomatic)}
            </Kpi>
            <Kpi icon="card" title={t('Cards made today', '今日成卡')} value={c.made} unit={cards}>
              {count(c.manual + c.automatic)}
              {t(' saved', ' 张已入鉴')}
            </Kpi>
            <Kpi icon="stack" title={t('All-time saves', '累计入鉴')} value={s.total} unit={cards}>
              {split(s.manual, s.automatic)}
            </Kpi>
            <Kpi icon="book" title={t('Currently held', '当前持有')} value={s.held} unit={cards}>
              {t('Excludes deleted cards', '扣除已删除收藏')}
            </Kpi>
          </div>
          <div className={css.pair}>
            <Outcomes r={r} t={t} />
            <Ranking r={r} t={t} lang={lang} />
          </div>
        </>
      )
    case 'cost':
      return (
        <>
          <div className={css.kpis}>
            <Kpi icon="cost" title={t('Scan cost today', '今日扫描费用')} value={spend(scan, t)}>
              {scan.unknownCalls || scan.reserved
                ? t('Settlement pending', '含待结算调用')
                : t('Settled charges', '已结算费用')}
            </Kpi>
            <Kpi icon="wallet" title={t('Scan budget left', '扫描可用')} value={money(scan.available)}>
              {t('Daily limit', '日限额')} {money(scan.limitMicros)}
            </Kpi>
            <Kpi icon="card" title={t('Cost per card', '每张成卡')} value={unit(scan.cards)}>
              {count(scan.cards)}
              {t(' cards', ' 张成卡')}
            </Kpi>
            <Kpi icon="stack" title={t('Catalog production', '目录制作费用')} value={spend(catalog, t)}>
              {t('Daily limit', '独立日预算')} {money(catalog.limitMicros)}
            </Kpi>
          </div>
          <Trend
            {...{ r, t, lang, page, select }}
            side={
              <section>
                <Heading
                  icon="wallet"
                  title={t("Today's budgets", '今日预算')}
                  open={() => navigate('budgets')}
                />
                <BudgetTable t={t} scan={scan} catalog={catalog} />
              </section>
            }
            units={
              <section className={css.units}>
                <Heading icon="cost" title={t('Scan unit costs today', '今日扫描单位成本')} />
                {(
                  [
                    [t('Per scan', '每次扫描'), scan.scans],
                    [t('Per card', '每张成卡'), scan.cards],
                    [t('Per manual save', '每次手动入鉴'), scan.manual],
                  ] as const
                ).map(([label, n]) => (
                  <div className={css.line} key={label}>
                    <span>
                      {label} · {count(n)}
                    </span>
                    <b>{unit(n)}</b>
                  </div>
                ))}
              </section>
            }
          />
        </>
      )
  }
}

type Daily = DashboardData['scan']
function spend(b: Daily, t: Context['t']) {
  if (!b.unknownCalls && !b.reserved) return money(b.settled)
  return (b.settled ? money(b.settled) + ' · ' : '') + t('Unsettled', '未结算')
}

function BudgetTable({ scan, catalog, t }: { scan: Daily; catalog: Daily; t: Context['t'] }) {
  const rows: [string, (b: Daily) => string][] = [
    [t('Daily limit', '日限额'), (b) => money(b.limitMicros)],
    [t('Settled', '已结算'), (b) => money(b.settled)],
    [t('Reserved', '预留'), (b) => money(b.reserved)],
    [
      t('Under review', '待核对'),
      (b) => money(b.reviewing) + ' · ' + count(b.unknownCalls) + t(' calls', ' 笔'),
    ],
    [t('Available', '可用'), (b) => money(b.available)],
    [
      t('Used', '已用'),
      (b) => pct(!b.settled && (b.unknownCalls || b.reserved) ? null : b.settled, b.limitMicros),
    ],
  ]
  return (
    <Table className={css.budgetTable}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">USD</TableHead>
          <TableHead scope="col">{t('Scans', '扫描')}</TableHead>
          <TableHead scope="col">{t('Catalog', '目录制作')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(([label, format]) => (
          <TableRow key={label}>
            <TableHead scope="row">{label}</TableHead>
            <TableCell>{format(scan)}</TableCell>
            <TableCell>{format(catalog)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Rate({ label, n, d }: { label: string; n: number | null; d: number | null }) {
  const value = pct(n, d)
  return (
    <div>
      <div className={css.line}>
        <span>{label}</span>
        <span className={css.fraction}>{count(n) + ' / ' + count(d)}</span>
        <b>{value}</b>
      </div>
      <div className={css.track}>{value !== '—' && <i style={{ width: value }} />}</div>
    </div>
  )
}
