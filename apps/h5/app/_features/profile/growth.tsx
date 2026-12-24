import { useEffect, useCallback, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'
import { rarity, rarityOptions } from '../cards'
import { Icon } from '../../_ui/icon'
import { Dialog, DialogHeading } from '../../_ui/dialog'
import s from './profile.module.css'

type Summary = components['schemas']['GrowthSummary']
type Translate = (zh: string, en: string) => string

export function useGrowth(playerId: string, signIn: () => void) {
  const [data, setData] = useState<Summary>()
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const reload = useCallback(() => refresh((n) => n + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    async function read() {
      const started = performance.now()
      const { data, error } = await api.GET('/v1/player/growth', {
        params: { header: { 'x-player-id': playerId } },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
      if (signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) throw new Error('Growth unavailable')
      setFailed(false)
      setData(data)
      const deadline = Math.min(Date.parse(data.resetAt), Date.parse(data.nextDeadline ?? data.resetAt))
      const delay = deadline - Date.parse(data.serverTime) - (performance.now() - started)
      // Another device may create a card after this snapshot. Check at most
      // a minute later, or at an earlier known deadline, without renewing login.
      timer = window.setTimeout(reload, Math.min(60000, Math.max(1000, delay)))
    }
    void read().catch(() => {
      if (!signal.aborted) {
        setData(undefined)
        setFailed(true)
      }
    })
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    if (channel) channel.onmessage = reload
    window.addEventListener('online', reload)
    return () => {
      controller.abort()
      clearTimeout(timer)
      channel?.close()
      window.removeEventListener('online', reload)
    }
  }, [playerId, revision, signIn])
  return { data, failed, reload }
}

function Meter({ data }: { data: Summary }) {
  return (
    <span className={s.meter} aria-hidden>
      <span style={{ width: Math.min(100, (100 * data.progress) / data.nextLevelXp) + '%' }} />
    </span>
  )
}

export function Level({ data, english }: { data: Summary; english: boolean }) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const { progress, nextLevelXp, level, totalXp, rewards } = data
  const left = Math.max(0, nextLevelXp - progress)
  const labels = rarityOptions(english)
  const xp = progress + ' / ' + nextLevelXp + '\u00a0XP'
  return (
    <>
      <button className={s.level} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={s.pair}>
          <span>LV.&nbsp;{level}</span>
          <span>{xp} ›</span>
        </span>
        <Meter data={data} />
      </button>
      {open && (
        <Dialog
          className={s.dialog + ' ' + s.growthDialog}
          aria-labelledby="level-title"
          onDismiss={close}
          scroll="top"
        >
          <DialogHeading id="level-title" english={english} close={close}>
            {tr('等级与经验', 'Level & XP')}
          </DialogHeading>
          <div className={s.details}>
            <div className={s.progress}>
              <strong>LV.&nbsp;{level}</strong>
              <span>{xp}</span>
            </div>
            <Meter data={data} />
            <div className={s.totals}>
              <span>{tr('升级还需', 'To next level')}</span>
              <strong>{left}&nbsp;XP</strong>
              <span>{tr('累计经验', 'Total earned')}</span>
              <span>{totalXp}&nbsp;XP</span>
            </div>
            <h3>{tr('如何获得经验', 'How to earn XP')}</h3>
            <p>
              {tr(
                '每个游戏日，每种动物首次入鉴时获得经验。',
                'Earn XP the first time you collect each species per game day.',
              )}
            </p>
            <dl className={s.rewards}>
              {(['common', 'uncommon', 'rare', 'epic', 'legendary'] as const).map((tier) => (
                <div key={tier}>
                  <dt>
                    <i aria-hidden style={{ backgroundColor: rarity(tier, english).backgroundColor }} />
                    {labels[tier]}
                  </dt>
                  <dd>+{rewards[tier]}&nbsp;XP</dd>
                </div>
              ))}
            </dl>
            <p className={s.bonus}>
              {tr('首次发现每种动物，额外获得 ', 'First discovery of each species adds ')}
              <strong>{rewards.first}&nbsp;XP</strong>
              {tr('。', '.')}
            </p>
          </div>
        </Dialog>
      )}
    </>
  )
}

export function days(n: number, tr: Translate) {
  return tr(n + '\u00a0天', n + (n === 1 ? '\u00a0day' : '\u00a0days'))
}
// Server dates are already local calendar days. Do not apply the device's offset again.
export function calendar(date: string, english: boolean, year = false) {
  return new Date(date).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
    timeZone: 'UTC',
    year: year ? 'numeric' : undefined,
    month: 'short',
    day: 'numeric',
  })
}
export function Streak({
  data,
  tr,
  english,
  back,
}: {
  data: Summary
  tr: Translate
  english: boolean
  back: () => void
}) {
  const { streak, longest, days: week } = data
  const today = week[week.length - 1]!
  const status = today.explored
    ? tr('今天已完成探索！', 'Exploration complete for today!')
    : streak
      ? tr('今天入鉴一张卡片，延续探索纪录。', 'Save a card today to keep your streak going.')
      : tr('今天入鉴一张卡片，开启连续探索。', 'Save a card today to start a streak.')
  return (
    <Dialog
      className={s.dialog + ' ' + s.growthDialog}
      aria-labelledby="streak-title"
      onDismiss={back}
      scroll="top"
    >
      <DialogHeading id="streak-title" english={english} close={back}>
        {tr('连续探索', 'Exploration streak')}
      </DialogHeading>
      <div className={s.details}>
        <div className={s.record}>
          <h3>{tr('连续探索 ' + days(streak, tr), days(streak, tr) + ' in a row')}</h3>
          <div>
            {tr('历史最高', 'Personal best')} <span>{days(longest, tr)}</span>
          </div>
        </div>
        <h3>{tr('最近七天', 'Last seven days')}</h3>
        <ol className={s.week}>
          {week.map(({ date, explored }) => (
            <li key={date} aria-current={date === today.date ? 'date' : undefined}>
              <time dateTime={date} aria-label={calendar(date, english, true)}>
                {tr('日一二三四五六', 'SMTWTFS')[new Date(date).getUTCDay()]}
              </time>
              <span
                data-explored={explored}
                role="img"
                aria-label={explored ? tr('已探索', 'Explored') : tr('未探索', 'Not explored')}
              >
                {explored ? <Icon name="paw" /> : '–'}
              </span>
              <b aria-hidden>{Number(date.slice(-2))}</b>
            </li>
          ))}
        </ol>
        <p role="status" className={s.todayStatus}>
          {today.explored && <Icon name="check" />}
          {status}
        </p>
      </div>
    </Dialog>
  )
}
