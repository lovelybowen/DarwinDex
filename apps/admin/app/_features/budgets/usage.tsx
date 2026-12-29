import { Wallet, CircleDollarSign, Clock, CircleHelp } from 'lucide-react'
import { Badge } from '../../_ui/base/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { money, unitCost, type Summary, type Daily, type Translate } from './model'
import css from './budgets.module.css'

function Alerts({ budget, t }: { budget: Daily; t: Translate }) {
  if (!budget.alerts.length) return null
  return (
    <div className="note warn">
      {budget.alerts.map((a) => (
        <div key={a.threshold}>
          {a.threshold}% {t('threshold reached', '已达到阈值')} ·{' '}
          {a.sentAt
            ? t('Alert sent', '已发送预警') + ' ' + a.sentAt.slice(11, 16) + ' UTC'
            : a.claimed
              ? t('Delivery unconfirmed', '发送待核对')
              : t('Queued', '等待发送')}
        </div>
      ))}
    </div>
  )
}

export function Usage({
  summary,
  view,
  t,
}: {
  summary: Summary
  view: 'scan' | 'catalog' | 'limit'
  t: Translate
}) {
  const scan = view !== 'catalog'
  const b = scan ? summary.scan : summary.catalog
  const labels = [
    t('Settled', '已用'),
    t('Reserved', '预留'),
    t('Under review', '待核对'),
    t('Available', '可用'),
  ]
  const icons = [CircleDollarSign, Clock, CircleHelp, Wallet] as const
  const values = [b.settled, b.reserved, b.reviewing, b.available]
  const percent = (v: number) => (b.limitMicros ? Math.round((v * 100) / b.limitMicros) + '%' : '—')
  const details = [
    percent(b.settled) + ' ' + t('of daily limit', '占日限额'),
    t('Accepted tasks', '已受理任务'),
    b.unknownCalls +
      ' ' +
      t(b.unknownCalls === 1 ? 'unsettled call' : 'unsettled calls', '笔待核对调用'),
    t('Daily budget', '日预算') + ' · ' + money(b.limitMicros),
  ]
  const steps = {
    identification: t('Identification', '识别'),
    illustration: t('Illustration', '个体插画'),
    text: t('Text & scores', '资料与评分'),
    clues: t('Discovery clues', '发现线索'),
    artwork: t('Separate artwork', '单独绘图'),
  }
  const total = values.reduce((sum, value) => sum + value, 0)
  const ring = (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {total ? (
        values.map((value, i) => (
          <circle
            key={labels[i]}
            cx="50"
            cy="50"
            r="39"
            pathLength={total}
            strokeDasharray={value + ' ' + (total - value)}
            strokeDashoffset={-values.slice(0, i).reduce((sum, v) => sum + v, 0)}
          />
        ))
      ) : (
        <circle cx="50" cy="50" r="39" />
      )}
    </svg>
  )
  if (view === 'limit')
    return (
      <section className={css.limit}>
        <div className="row">
          <h2>{t('Player scans · Daily limit', '玩家扫描 · 日限额')}</h2>
          <strong>{money(b.limitMicros)}</strong>
        </div>
        <div className={css.mix}>
          <div className={css.gauge}>
            {ring}
            <div>
              <strong>{percent(b.available)}</strong>
              {t('Available', '可用')}
            </div>
          </div>
          <div className={css.shares}>
            {labels.map((label, i) => (
              <div key={label}>
                <span className={css.legend}>{label}</span>
                <span>{percent(values[i]!)}</span>
                <b>{money(values[i]!)}</b>
              </div>
            ))}
          </div>
        </div>
        {b.limited && (
          <div className="note warn">
            <h2>{t('New scans paused', '新扫描已暂停')}</h2>
            {t(
              'Accepted scans continue. Player credits cannot override the limit. New scans resume when enough budget is available.',
              '已受理扫描继续，补发次数不能绕过限额。待余额充足后恢复新扫描。',
            )}
          </div>
        )}
        <Alerts budget={b} t={t} />
        <div className={css.limitFooter}>
          {t('Next reset', '下次重置')} <b>00:00 UTC</b>
        </div>
      </section>
    )
  const costs = [b.scans, b.cards, b.manual]
  const counts = [t('scans', '次扫描'), t('cards', '张卡片'), t('manual saves', '次手动入鉴')]
  return (
    <>
      <div className={css.metrics}>
        {labels.map((label, i) => {
          const Icon = icons[i]!
          return (
            <section key={label}>
              <span className={css.metricLabel}>
                <Icon size={18} />
                {label}
              </span>
              <strong>{money(values[i]!)}</strong>
              <small>{details[i]}</small>
            </section>
          )
        })}
      </div>
      <Alerts budget={b} t={t} />
      {scan ? (
        <div className={css.allocation}>
          <section>
            <h2>{t('Cost allocation', '费用构成')}</h2>
            <div className={css.mix}>
              {ring}
              <div className={css.shares}>
                {labels.map((label, i) => (
                  <div key={label}>
                    <span className={css.legend}>{label}</span>
                    <b>{percent(values[i]!)}</b>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section>
            <div className="row">
              <h2>{t('Unit costs', '单位成本')}</h2>
              {(b.unknownCalls > 0 || b.reserved > 0) && (
                <small>{t('Provisional until all costs settle.', '费用全部结清前为暂估。')}</small>
              )}
            </div>
            <div className={css.units}>
              {[
                t('Per scan', '每次扫描'),
                t('Per card', '每张卡片'),
                t('Per manual save', '每次手动入鉴'),
              ].map((label, i) => (
                <div key={label}>
                  <span>{label}</span>
                  <b>{unitCost(b, costs[i]!, t)}</b>
                  <small>
                    {costs[i]} {counts[i]}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        b.limited && (
          <div className="note warn">
            {t(
              'New paid production tasks paused. Increase the limit, settle pending charges or wait for the UTC reset. Scans continue independently.',
              '新的付费制作任务已暂停。可上调限额、核对费用或等待 UTC 重置，玩家扫描不受影响。',
            )}
          </div>
        )
      )}
      <section className={css.ledger}>
        <div className="row">
          <h2>{scan ? t('Today’s ledger', '今日明细') : t('Model calls · Ledger', '模型调用明细')}</h2>
          <small>{t('Includes retries and failed calls', '含失败和重试调用')}</small>
        </div>
        <Table containerClassName={css.scroll} className={!scan ? css.production : undefined}>
          <TableHeader>
            <TableRow>
              {[
                t('Model task', '模型任务'),
                t('Calls', '调用'),
                t('Retries', '重试'),
                labels[0],
                ...(scan ? [t('Reserved calls', '预留调用')] : []),
                t('Unknown calls', '待核对调用'),
                ...(!scan ? [t('Status', '状态')] : []),
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {b.ledger.map((row) => (
              <TableRow key={row.step}>
                <TableCell>{steps[row.step]}</TableCell>
                <TableCell>{row.calls}</TableCell>
                <TableCell>{row.retries}</TableCell>
                <TableCell>{money(row.settled)}</TableCell>
                {scan && <TableCell>{row.reserved}</TableCell>}
                <TableCell>{row.unknown}</TableCell>
                {!scan && (
                  <TableCell>
                    <Badge variant={row.unknown || row.reserved ? 'secondary' : 'success'}>
                      {row.unknown
                        ? t('Checking', '待核对')
                        : row.reserved
                          ? t('Reserved', '预留')
                          : t('Settled', '已用')}
                    </Badge>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <small>
          {!b.ledger.length
            ? t('No model calls today.', '今日暂无模型调用。')
            : t(
                'Unknown costs are excluded from the settled total until confirmed.',
                '未知费用核对前不计入已用金额。',
              )}
        </small>
      </section>
    </>
  )
}
