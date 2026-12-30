import { missingValue } from '../../_lib/display'
import { Activity, History, ScanLine, Images } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { Badge } from '../../_ui/base/badge'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { money } from '../budgets'
import { balance, reason } from './scan-outcome'
import { userTime } from './timeline'
import ui from '../../_ui/workspace.module.css'
import css from './scan-detail.module.css'

type Scan = components['schemas']['AdminScan']
type Translate = WorkspaceProps['t']
type Props = { t: Translate; scan: Scan }
function ImageRead({ scan, t, original }: { original: boolean } & Props) {
  const [failed, fail] = useState(false)
  const label = original ? t('Original photo', '原照') : t('Individual illustration', '个体插画')
  return (
    <div>
      <span className={css.label}>
        <Images />
        {label}
      </span>
      {failed ? (
        <p>{t('Image unavailable.', '图片不可用。')}</p>
      ) : (
        <img
          alt={label}
          crossOrigin="use-credentials"
          onError={() => fail(true)}
          src={
            process.env.NEXT_PUBLIC_API_URL +
            '/v1/admin/scans/' +
            scan.scanId +
            (original ? '/original' : '/illustration')
          }
        />
      )}
    </div>
  )
}
function Observation({ scan, t }: Props) {
  const [open, setOpen] = useState(scan.outcome !== 'automatic')
  const discarded = scan.outcome === 'discarded'
  const removed = discarded || scan.deletedAt || scan.outcome === 'deleted'
  const automatic = scan.outcome === 'automatic'
  return (
    <section className={css.observation}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2>{scan.name ? t(scan.name.en, scan.name.zh) : t('Observation', '观察')}</h2>
        {scan.scientificName && <i className="text-muted-foreground">{scan.scientificName}</i>}
        {scan.speciesId && (
          <small title={scan.speciesId} className="font-mono">
            {scan.speciesId.slice(0, 8)}
          </small>
        )}
      </div>
      {removed ? (
        <div className="note warn">
          {discarded
            ? t(
                'Discarded. The card and original are no longer accessible. No XP or collection was recorded.',
                '玩家已丢弃。卡片和原照不可用，未入鉴，未获得经验。',
              )
            : t('Card deleted. Images unavailable.', '已删卡，图片不可用。')}
        </div>
      ) : (
        <>
          {automatic && <p>{t('Auto-saved after 30 minutes.', '成卡满 30 分钟后自动入鉴。')}</p>}
          {!scan.readable || scan.cleanedAt ? (
            <div className="note">
              {scan.cleanedAt
                ? t('Original cleared', '原照已清理')
                : t('Original unavailable', '原照不可用')}
              {scan.outcome === 'no_card' && (
                <small>{t('This scan ended without a card.', '本次扫描未成卡。')}</small>
              )}
            </div>
          ) : (
            <>
              {automatic && (
                <Button
                  variant="outline"
                  className="h-auto whitespace-normal"
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                >
                  {open
                    ? t('Hide photos', '收起图片')
                    : t(
                        'View photos · Opening the original is logged.',
                        '查看图片 · 打开原照会记录访问。',
                      )}
                </Button>
              )}
              {open && <Comparison scan={scan} t={t} />}
            </>
          )}
        </>
      )}
    </section>
  )
}
function Comparison(props: Props) {
  return (
    <div className={css.photos}>
      <ImageRead {...props} original />
      {props.scan.cardId && <ImageRead {...props} original={false} />}
    </div>
  )
}
function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      {label}
      <b>{children}</b>
    </div>
  )
}
function Timeline({ scan: s, t }: Props) {
  const events: [string, string | null][] = [
    [t('Received', '接收'), s.receivedAt],
    [t('Card ready', '成卡'), s.readyAt],
    [
      s.outcome === 'manual' ? t('Saved manually', '手动入鉴') : t('Saved automatically', '自动入鉴'),
      s.savedAt,
    ],
    [t('Discarded by player', '主动丢弃'), s.discardedAt],
    [t('Card deleted', '已删卡'), s.deletedAt],
    [t('Final decision', '最终确认'), s.settledAt],
    [t('System credit', '系统补发'), s.creditDay ? s.settledAt : null],
    [t('Photo removed', '图片清理'), s.cleanedAt],
  ]
  return (
    <section className={css.events}>
      <h2 className={css.label}>
        <History />
        {t('Timeline · UTC', '时间线 · UTC')}
      </h2>
      <div className={ui.lines}>
        {events
          .filter((entry): entry is [string, string] => !!entry[1])
          .sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]))
          .map(([label, at]) => (
            <Line key={label} label={label}>
              {userTime(at, true)}
            </Line>
          ))}
      </div>
    </section>
  )
}
function compact(s: Scan) {
  return s.outcome === 'automatic' || s.outcome === 'discarded' || !!s.deletedAt
}
function duration(c: Scan['calls'][number]) {
  return c.reportedAt && c.sentAt
    ? ((Date.parse(c.reportedAt) - Date.parse(c.sentAt)) / 1000).toString() + ' s'
    : missingValue
}
export function ScanDetail({ scan: s, t }: Props) {
  const retries = s.calls.filter((c) => c.attempt > 1).length
  const props = { scan: s, t }
  const status = {
    prepared: t('Prepared', '准备中'),
    sent: t('Sent', '已发送'),
    unknown: t('Unknown', '未知'),
    not_sent: t('Not sent', '未发送'),
    rejected: t('Rejected', '已拒绝'),
    failed: t('Failed', '失败'),
    saved: t('Saved', '已保存'),
  }
  const calls = s.calls.map((c) => {
    const stage = c.step === 'identification' ? t('Vision', '识别') : t('Art', '绘图')
    const charge =
      c.billing === 'reviewing'
        ? t('Under review', '待核对')
        : c.billing === 'reserved'
          ? t('Reserved', '预留')
          : money(c.actualMicros)
    return (
      <li key={c.step + c.attempt}>
        <b>
          {stage} · {c.attempt}
        </b>
        <span>{c.model}</span>
        <Badge
          variant={
            c.status === 'saved' ? 'success' : c.status === 'failed' ? 'destructive' : 'secondary'
          }
        >
          {status[c.status]}
        </Badge>
        <span>
          {duration(c)} · {charge}
        </span>
      </li>
    )
  })
  const failed = s.calls.findLast((c) =>
    ['failed', 'unknown', 'rejected', 'not_sent'].includes(c.status),
  )
  const error = s.reason ? reason(t, s.reason) : failed ? status[failed.status] : missingValue
  return (
    <>
      {s.creditDay && (
        <div className="note warn">
          {t(
            'Final decision after the daily reset. One extra scan was granted on ',
            '跨日确认，系统补发 1 次，到账游戏日 ',
          )}
          {s.creditDay}
        </div>
      )}
      <div className={css.record}>
        <div className={css.scanMain}>
          <Observation {...props} />
          <section className={css.model}>
            <div className="row">
              <h2 className={css.label}>
                <Activity />
                {t('Model calls', '识别与绘图')}
              </h2>
              <span>
                {t('Calls', '调用')} {s.calls.length} · {t('Retries', '重试')} {retries}
                {error !== missingValue && (
                  <>
                    {' '}
                    · {t('Error', '错误')} {error}
                  </>
                )}
              </span>
            </div>
            {calls.length > 0 && <ol className={css.calls}>{calls}</ol>}
            <div className={css.totals}>
              <Line label={t('Settled total', '已结算合计')}>{money(s.paid)}</Line>
              {!!s.reserved && <Line label={t('Reserved', '预留')}>{money(s.reserved)}</Line>}
              {!!s.unknown && (
                <Line label={t('Under review · held', '待核对 · 预留') + ' x ' + s.unknown}>
                  {money(s.reviewing)}
                </Line>
              )}
            </div>
            {s.creditDay ? (
              <div className="note">
                {t('A scan credit does not reverse model costs.', '补发后调用费用不变。')}
              </div>
            ) : (
              !compact(s) &&
              s.reconciledAt && (
                <div className={'note ' + css.settled}>
                  {t('Settled · No outstanding charges.', '已核销 · 无待核对费用。')}
                </div>
              )
            )}
          </section>
        </div>
        <div className={css.scanSide}>
          <section>
            <h2 className={css.label}>
              <ScanLine />
              {t('Scan record', '扫描记录')}
            </h2>
            <div className={ui.lines}>
              <Line label={t('Player', '玩家')}>
                {s.nickname}
                <small title={s.playerId}>{s.playerId.slice(0, 8)}</small>
              </Line>
              <Line label={t('Card', '卡片')}>{s.cardId?.slice(0, 8) ?? missingValue}</Line>
              <Line label={t('Balance change', '次数变动')}>{balance(t, s.balance)}</Line>
              <Line label={t('Allowance', '次数来源')}>
                {s.allowance === 'free' ? t('Free', '免费') : t('Extra', '额外')}
              </Line>
            </div>
          </section>
          <Timeline {...props} />
        </div>
      </div>
      <details className={css.ledger}>
        <summary>{t('Identifiers, game day and UTC budget', '编号、游戏日与 UTC 预算')}</summary>
        <div className={ui.lines}>
          <Line label={t('Scan', '扫描')}>{s.scanId}</Line>
          <Line label={t('Player', '玩家')}>{s.playerId}</Line>
          <Line label={t('Card', '卡片')}>{s.cardId ?? missingValue}</Line>
          <Line label={t('Matched species', '匹配物种')}>{s.speciesId ?? missingValue}</Line>
          <Line label={t('Stage', '处理状态')}>{s.stage}</Line>
          <Line label={t('Game day', '游戏日')}>
            {s.gameDay} · {s.timeZone}
          </Line>
          <Line label={t('Budget day · UTC', '预算日 · UTC')}>{s.budgetDay ?? missingValue}</Line>
          <Line label={t('Initial hold', '原预留')}>{money(s.initialMicros)}</Line>
          <Line label={t('Reconciled · UTC', '核销 · UTC')}>
            {s.reconciledAt ? userTime(s.reconciledAt, true) : missingValue}
          </Line>
          {s.calls.map((c) => (
            <Line key={c.step + c.attempt} label={c.step + ' ' + c.attempt + ' · ' + c.status}>
              {c.sentAt ?? missingValue} / {c.reportedAt ?? missingValue}
            </Line>
          ))}
        </div>
      </details>
    </>
  )
}
