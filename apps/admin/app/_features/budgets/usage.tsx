import { money, unitCost, type Summary, type Daily, type Translate } from './model'
import ui from '../../_ui/workspace.module.css'
import css from './budgets.module.css'

function Alerts({ budget, t }: { budget: Daily; t: Translate }) {
  if (!budget.alerts.length)
    return (
      <div className="note">
        {t('Warning thresholds', '预警阈值')} · {budget.thresholds.join('% / ')}% ·{' '}
        {budget.email ?? t('Set a notification email in Settings', '请在设置中输入通知邮箱')}
      </div>
    )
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
  settings,
}: {
  summary: Summary
  view: 'scan' | 'catalog' | 'limit'
  t: Translate
  settings: () => void
}) {
  const scan = view !== 'catalog'
  const b = scan ? summary.scan : summary.catalog
  const settingsLink = (
    <button className={css.link} onClick={settings}>
      {t('Budget settings', '预算设置')}
    </button>
  )
  const labels = [
    t('Settled', '已用'),
    t('Reserved', '预留'),
    t('Under review', '待核对'),
    t('Available', '可用'),
  ]
  const values = [b.settled, b.reserved, b.reviewing, b.available]
  const percent = (v: number) => (b.limitMicros ? Math.round((v * 100) / b.limitMicros) + '%' : '—')
  const details = [
    percent(b.settled) + ' ' + t('of daily limit', '占日限额'),
    t('Accepted tasks', '已受理任务'),
    b.unknownCalls +
      ' ' +
      t(b.unknownCalls === 1 ? 'unsettled call' : 'unsettled calls', '笔待核对调用'),
    <span key="available" className="row">
      {t('Daily budget', '日预算')} · {money(b.limitMicros)}
      {settingsLink}
    </span>,
  ]
  const steps = {
    identification: t('Identification', '识别'),
    illustration: t('Illustration', '个体插画'),
    text: t('Text & scores', '资料与评分'),
    clues: t('Discovery clues', '发现线索'),
    artwork: t('Separate artwork', '单独绘图'),
  }
  if (view === 'limit')
    return (
      <div className={ui.columns}>
        <section>
          <h2>
            {b.limited
              ? t('New scans paused', '新扫描已暂停')
              : t('Player scans · Daily limit', '玩家扫描 · 日限额')}
          </h2>
          <div className={ui.lines}>
            <div>
              {t('Limit', '限额')}
              <b>{money(b.limitMicros)}</b>
            </div>
            {labels.map((label, i) => (
              <div key={label}>
                {label}
                <b>{money(values[i]!)}</b>
              </div>
            ))}
          </div>
          <div className="note warn">
            {b.limited
              ? t(
                  'Insufficient funds for another scan. Accepted scans continue. Player credits cannot override the limit.',
                  '余额不足以受理新扫描。已受理扫描继续，补发次数不能绕过限额。',
                )
              : t('Sufficient budget for a new scan.', '预算可受理新扫描。')}
          </div>
        </section>
        <div className={ui.stack}>
          <section>
            <h2>{t('Recovery', '恢复条件')}</h2>
            <div className={ui.lines}>
              <div>
                {t('Next reset', '下次重置')}
                <b>00:00 UTC</b>
              </div>
            </div>
            <Alerts budget={b} t={t} />
            <p>
              {t(
                'New scans can resume when enough budget is available. Review pending costs or adjust the scan budget.',
                '待余额充足即可恢复扫描。可核对未结费用或调整扫描预算。',
              )}
            </p>
            {settingsLink}
          </section>
          <section>
            <h2>{t('Catalog production', '物种制作')}</h2>
            <div className={ui.lines}>
              <div>
                {t('Independent budget', '制作预算')}
                <b>{money(summary.catalog.available)}</b>
              </div>
            </div>
          </section>
        </div>
      </div>
    )
  const costs = [b.scans, b.cards, b.manual]
  return (
    <>
      <div className={css.metrics}>
        {labels.map((label, i) => (
          <section key={label}>
            <span>{label}</span>
            <strong>{money(values[i]!)}</strong>
            <small>{details[i]}</small>
          </section>
        ))}
      </div>
      {(scan || b.alerts.length > 0) && <Alerts budget={b} t={t} />}
      {scan ? (
        <div className={css.allocation}>
          <section>
            <h2>{t('Cost allocation', '费用构成')}</h2>
            <div className={css.bar}>
              {values.map((value, i) => (
                <span key={i} style={{ flex: value }} />
              ))}
            </div>
            <div className={ui.lines}>
              {labels.map((label, i) => (
                <div key={label}>
                  <span className={css.legend}>{label}</span>
                  <b>{percent(values[i]!)}</b>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2>{t('Unit costs', '单位成本')}</h2>
            <div className={ui.lines}>
              {[
                t('Per scan', '每次扫描'),
                t('Per card', '每张卡片'),
                t('Per manual save', '每次手动入鉴'),
              ].map((label, i) => (
                <div key={label}>
                  {label}
                  <b>{unitCost(b, costs[i]!, t)}</b>
                </div>
              ))}
            </div>
            <small>
              {b.scans} {t('scans', '次扫描')} · {b.cards} {t('cards', '张卡片')} · {b.manual}{' '}
              {t('manual saves', '次手动入鉴')}.{' '}
              {t('Provisional until all costs settle.', '费用全部结清前为暂估。')}
            </small>
          </section>
        </div>
      ) : (
        <div className={b.limited ? 'note warn' : 'note'}>
          {b.thresholds.join('% / ')}% ·{' '}
          {b.limited
            ? t(
                'New paid production tasks paused. Increase the limit, settle pending charges or wait for the UTC reset. Scans continue independently.',
                '新的付费制作任务已暂停。可上调限额、核对费用或等待 UTC 重置，玩家扫描不受影响。',
              )
            : t(
                'Catalog only. Exhaustion pauses new paid production tasks only. Player scans are independent.',
                '仅计物种制作。耗尽时暂停新的付费制作任务，玩家扫描不受影响。',
              )}
        </div>
      )}
      <section className={css.ledger}>
        <div className="row">
          <h2>{scan ? t('Today’s ledger', '今日明细') : t('Model calls · Ledger', '模型调用明细')}</h2>
          <small>{t('Includes retries and failed calls', '含失败和重试调用')}</small>
        </div>
        <div className={css.scroll}>
          <table className={!scan ? css.production : undefined}>
            <thead>
              <tr>
                {[
                  t('Model task', '模型任务'),
                  t('Calls', '调用'),
                  t('Retries', '重试'),
                  labels[0],
                  ...(scan ? [t('Reserved calls', '预留调用')] : []),
                  t('Unknown calls', '待核对调用'),
                  ...(!scan ? [t('Status', '状态')] : []),
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.ledger.map((row) => (
                <tr key={row.step}>
                  <td>{steps[row.step]}</td>
                  <td>{row.calls}</td>
                  <td>{row.retries}</td>
                  <td>{money(row.settled)}</td>
                  {scan && <td>{row.reserved}</td>}
                  <td>{row.unknown}</td>
                  {!scan && (
                    <td>
                      <span className={row.unknown || row.reserved ? css.pending : css.settled}>
                        {row.unknown
                          ? t('Checking', '待核对')
                          : row.reserved
                            ? t('Reserved', '预留')
                            : t('Settled', '已用')}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
