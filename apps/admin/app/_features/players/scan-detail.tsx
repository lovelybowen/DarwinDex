import { Activity, History, ScanLine, Images } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { Badge } from '../../_ui/base/badge'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { money } from '../budgets'
import { stamp } from '../../_lib/stamp'
import { outcome } from './timeline'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'

type Scan = components['schemas']['AdminScan']
type Translate = WorkspaceProps['t']
type Props = { t: Translate; scan: Scan }
export function balance(t: Translate, key: Scan['balance']) {
  return {
    reserved: t('Reserved', '预留'),
    used: t('1 used', '扣 1 次'),
    returned: t('Returned', '当日返还'),
    carryover: t('1 used · 1 credited', '扣 1 次 · 跨日补 1 次'),
  }[key]
}
export function reason(t: Translate, key: NonNullable<Scan['reason']>) {
  return {
    no_animal: t('No animal', '未发现动物'),
    unclear: t('Unclear', '无法确认'),
    ambiguous: t('Ambiguous', '匹配不明确'),
    outside: t('Not listed', '未收录'),
    paused: t('Paused', '暂停收录'),
    failed: t('Failed', '系统失败'),
  }[key]
}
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
  const species = (
    <p className={css.speciesName}>
      <strong>{scan.name ? t(scan.name.en, scan.name.zh) : '-'}</strong> ·{' '}
      <i>{scan.scientificName ?? '-'}</i> ·{' '}
      <span title={scan.speciesId ?? undefined}>{scan.speciesId?.slice(0, 8) ?? '-'}</span>
    </p>
  )
  if (scan.outcome === 'discarded' || scan.deletedAt || scan.outcome === 'automatic')
    return (
      <section>
        <h2>{t('Collection', '收藏')}</h2>
        {scan.outcome === 'discarded' ? (
          <div className="note warn">
            {t(
              'Discarded. The card and original are no longer accessible. No XP or collection was recorded.',
              '玩家已丢弃。卡片和原照不可用，未入鉴，未获得经验。',
            )}
          </div>
        ) : scan.deletedAt ? (
          <div className="note warn">
            {outcome(t, scan.outcome)} · {t('Card deleted. Images unavailable.', '已删卡，图片不可用。')}
          </div>
        ) : (
          <>
            <div className="note">
              {scan.cardId?.slice(0, 8)}
              {species}
              {t('Auto-saved after 30 minutes.', '成卡满 30 分钟后自动入鉴。')}
            </div>
            {scan.readable && (
              <Button
                variant="outline"
                className="h-auto whitespace-normal"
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
          </>
        )}
        {scan.readable && open && <Comparison scan={scan} t={t} />}
      </section>
    )
  return (
    <section>
      {scan.name || scan.scientificName ? species : <h2>{t('Observation', '观察')}</h2>}
      {scan.readable ? (
        <Comparison scan={scan} t={t} />
      ) : (
        <div className={css.cleared}>
          <strong>
            {scan.cleanedAt
              ? t('Original cleared', '原照已清理')
              : t('Original unavailable', '原照不可用')}
          </strong>
          {t('This scan ended without a card.', '本次扫描未成卡。')}
          <small>{t('No illustration is available.', '没有可用的插画。')}</small>
        </div>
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
  const time = (at: string) =>
    (at.slice(0, 10) === s.receivedAt.slice(0, 10) ? '' : stamp(at, true).split(' · ')[0] + ' · ') +
    new Date(at).toISOString().slice(11, 19)
  return (
    <section className={css.events}>
      <h2 className={css.label}>
        <History />
        {t('Timeline · UTC', '时间线 · UTC')}
      </h2>
      <div className={ui.lines}>
        <Line label={t('Received', '接收')}>{time(s.receivedAt)}</Line>
        {s.readyAt && <Line label={t('Card ready', '成卡')}>{time(s.readyAt)}</Line>}
        {s.savedAt && (
          <Line
            label={
              s.outcome === 'manual'
                ? t('Saved manually', '手动入鉴')
                : t('Saved automatically', '自动入鉴')
            }
          >
            {time(s.savedAt)}
          </Line>
        )}
        {s.discardedAt && (
          <Line label={t('Discarded by player', '主动丢弃')}>{time(s.discardedAt)}</Line>
        )}
        {s.deletedAt && <Line label={t('Card deleted', '已删卡')}>{time(s.deletedAt)}</Line>}
        {s.settledAt && <Line label={t('Final decision', '最终确认')}>{time(s.settledAt)}</Line>}
        {s.creditDay && s.settledAt && (
          <Line label={t('System credit', '系统补发')}>{time(s.settledAt)}</Line>
        )}
        {s.cleanedAt && <Line label={t('Photo removed', '图片清理')}>{time(s.cleanedAt)}</Line>}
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
    : '-'
}
export function ScanDetail({ scan: s, t }: Props) {
  const retries = s.calls.filter((c) => c.attempt > 1).length
  const props = { scan: s, t }
  const calls = s.calls.map((c) => {
    const stage = c.step === 'identification' ? t('Vision', '识别') : t('Art', '绘图')
    const charge =
      c.billing === 'reviewing'
        ? t('Under review', '待核对')
        : c.billing === 'reserved'
          ? t('Reserved', '预留')
          : money(c.actualMicros)
    return (
      <Line key={c.step + c.attempt} label={stage + ' ' + c.attempt + ' · ' + c.model}>
        {duration(c)} · {charge}
        {c.status !== 'saved' && <small>{c.status}</small>}
      </Line>
    )
  })
  const error = s.reason
    ? reason(t, s.reason)
    : (s.calls.findLast((c) => ['failed', 'unknown', 'rejected', 'not_sent'].includes(c.status))
        ?.status ?? '-')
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
        <div className={css.observation}>
          <Observation {...props} />
        </div>
        <section>
          <h2 className={css.label}>
            <ScanLine />
            {t('Scan record', '扫描记录')}
          </h2>
          <div className={ui.lines}>
            <Line label={t('Card', '卡片')}>{s.cardId?.slice(0, 8) ?? '-'}</Line>
            <Line label={t('Outcome', '结果')}>
              <Badge variant={s.reason === 'failed' ? 'destructive' : 'secondary'}>
                {s.reason ? reason(t, s.reason) : outcome(t, s.outcome)}
              </Badge>
            </Line>
            <Line label={t('Balance', '次数')}>{balance(t, s.balance)}</Line>
          </div>
        </section>
        <Timeline {...props} />
      </div>
      <section className={css.model}>
        <div className="row">
          <h2 className={css.label}>
            <Activity />
            {t('Model calls', '识别与绘图')}
          </h2>
          <span>
            {t('Calls', '调用')} {s.calls.length} · {t('Retries', '重试')} {retries}
            {error !== '-' && (
              <>
                {' '}
                · {t('Error', '错误')} {error}
              </>
            )}
          </span>
        </div>
        {calls.length > 0 && <div className={ui.lines + ' ' + css.calls}>{calls}</div>}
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
      <details className={css.ledger}>
        <summary>{t('Identifiers, game day and UTC budget', '编号、游戏日与 UTC 预算')}</summary>
        <div className={ui.lines}>
          <Line label={t('Scan', '扫描')}>{s.scanId}</Line>
          <Line label={t('Player', '玩家')}>{s.playerId}</Line>
          <Line label={t('Card', '卡片')}>{s.cardId ?? '-'}</Line>
          <Line label={t('Matched species', '匹配物种')}>{s.speciesId ?? '-'}</Line>
          <Line label={t('Stage', '处理状态')}>{s.stage}</Line>
          <Line label={t('Game day', '游戏日')}>
            {s.gameDay} · {s.timeZone}
          </Line>
          <Line label={t('Allowance', '扫描次数')}>
            {s.allowance === 'free' ? t('Free', '免费') : t('Extra', '额外')}
          </Line>
          <Line label={t('Budget day · UTC', '预算日 · UTC')}>{s.budgetDay ?? '-'}</Line>
          <Line label={t('Initial hold', '原预留')}>{money(s.initialMicros)}</Line>
          <Line label={t('Reconciled · UTC', '核销 · UTC')}>
            {s.reconciledAt ? stamp(s.reconciledAt, true) : '-'}
          </Line>
          {s.calls.map((c) => (
            <Line key={c.step + c.attempt} label={c.step + ' ' + c.attempt + ' · ' + c.status}>
              {c.sentAt ?? '-'} / {c.reportedAt ?? '-'}
            </Line>
          ))}
        </div>
      </details>
    </>
  )
}
