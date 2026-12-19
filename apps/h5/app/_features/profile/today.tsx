import { useEffect, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Handheld } from '../../_ui/handheld'
import { ScanKey } from '../../_ui/navigation'
import { ReadFeedback } from '../../_ui/read-feedback'
import { useResetClock } from '../scan-balance'
import { useGrowth } from './growth'
import { ProfileImage } from './profile-cards'
import form from '../../_ui/form.module.css'
import s from './today.module.css'

type Props = {
  playerId: string
  signIn: () => void
  english: boolean
  balance: Omit<components['schemas']['ScanBalance'], 'restriction'>
  navigation: ReactNode
  saved?: ReactNode
}

export function Exhausted(props: Props) {
  const growth = useGrowth(props.playerId, props.signIn)
  return <Today {...props} growth={growth} />
}

export function Today({
  playerId,
  signIn,
  english,
  balance,
  navigation,
  saved,
  scan,
  growth,
}: Props & { scan?: () => void; growth: ReturnType<typeof useGrowth> }) {
  const { dailyRemaining, extraRemaining, remaining, used, resetAt, serverTime, allowance } = balance
  const tr = (zh: string, en: string) => (english ? en : zh)
  const time = useResetClock(resetAt, serverTime)
  const empty = remaining === 0
  const { data, reload } = growth
  const today = data?.today
  useEffect(() => {
    if (!data || Date.parse(serverTime) <= Date.parse(data.serverTime)) return
    if (
      used !== data.today?.used ||
      dailyRemaining !== data.dailyRemaining ||
      extraRemaining !== data.extraRemaining
    )
      reload()
  }, [data, serverTime, used, dailyRemaining, extraRemaining, reload])
  const onlyCard = today?.thumbnails.length === 1 ? today.thumbnails[0] : undefined
  return (
    <Handheld
      english={english}
      title={tr('今日扫描', 'TODAY’S SCANS')}
      secondary={navigation}
      primary={
        scan && !empty ? (
          <ScanKey english={english} scan={scan} />
        ) : (
          <button data-key="main" type="button" disabled>
            {tr('次数已用尽', 'NO SCANS LEFT')}
          </button>
        )
      }
    >
      <div className={form.form}>
        {saved}
        <section className={form.box}>
          <h1 className={s.title}>
            {empty ? tr('今日次数已用尽', 'All scans used') : tr('今日余额', 'Today’s balance')}
          </h1>
          <strong className={s.left}>
            {tr(`剩余 ${remaining} 次`, `${remaining} ${remaining === 1 ? 'scan' : 'scans'} left`)}
          </strong>
          <div className={s.detail}>
            {tr('每日免费次数', 'Daily scans left')}
            <span>
              {dailyRemaining}/{allowance}
            </span>
          </div>
          <div className={s.detail}>
            {tr('当日补发次数', 'Extra scans left')}
            <span>{extraRemaining}</span>
          </div>
          <div className={s.detail}>
            {tr('距离重置', 'Daily reset in')}
            <span>{time}</span>
          </div>
        </section>
        <div className={s.totals}>
          <div className={form.box}>
            <strong>{used ?? today?.used ?? '—'}</strong>
            {tr('已扣次数', 'Scans used')}
          </div>
          <div className={form.box}>
            <strong>{today?.returned ?? '—'}</strong>
            {tr('已返还', 'Returned')}
          </div>
          <div className={form.box}>
            <strong>{today?.xp ?? '—'}</strong>
            {tr('获得经验', 'XP earned')}
          </div>
        </div>
        {today ? (
          <section className={form.box}>
            <h2 className={s.title}>{tr('今日收藏', 'Today’s collection')}</h2>
            <div className={s.cards}>
              {today.thumbnails.map((card) => (
                <span key={card.id} title={english ? card.commonName.en : card.commonName.zh}>
                  <ProfileImage
                    playerId={playerId}
                    signIn={signIn}
                    cardId={card.id}
                    alt={onlyCard ? '' : english ? card.commonName.en : card.commonName.zh}
                  />
                </span>
              ))}
              <div>
                {onlyCard && (
                  <strong>{english ? onlyCard.commonName.en : onlyCard.commonName.zh}</strong>
                )}
                {tr(
                  `${today.cards} 张卡 · 首次发现 ${today.discoveries} 种`,
                  `${today.cards} ${today.cards === 1 ? 'card' : 'cards'} · ${today.discoveries} new species`,
                )}
              </div>
            </div>
          </section>
        ) : growth.failed || growth.data ? (
          <ReadFeedback
            state="error"
            retry={growth.reload}
            label={tr('重试', 'Retry')}
            className={s.retry}
          >
            {tr('无法读取今日探索。', 'Could not load today’s activity.')}
          </ReadFeedback>
        ) : (
          <ReadFeedback state="loading">
            {tr('正在读取今日探索…', 'Loading today’s activity…')}
          </ReadFeedback>
        )}
        <div className={s.info}>
          {today && (
            <div>
              {tr('今日扫描次数', 'Total scans today')} · {today.scans}
            </div>
          )}
          {empty
            ? tr(
                '重置后再来吧。你仍可查看图鉴和个人资料。',
                'Come back after the reset. Your Dex and Profile are always available.',
              )
            : tr(
                '先用每日免费次数，未使用的补发次数将在重置时失效。',
                'Daily scans are used first. Unused extra scans expire at reset.',
              )}
        </div>
      </div>
    </Handheld>
  )
}
