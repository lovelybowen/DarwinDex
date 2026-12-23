import { useEffect, useCallback, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { playerApi as api } from '../auth'
import { Handheld } from '../../_ui/handheld'
import { Icon } from '../../_ui/icon'
import { Dialog } from '../../_ui/dialog'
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

export function Level({ data, tr }: { data: Summary; tr: Translate }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const { progress, nextLevelXp, level, totalXp, rewards } = data
  const left = Math.max(0, nextLevelXp - progress)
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
        <Dialog className={s.dialog} aria-labelledby="level-title" onDismiss={close} scroll="keyboard">
          <h2 id="level-title">{tr(level + '\u00a0级', 'Level\u00a0' + level)}</h2>
          <div className={s.pair}>
            {tr('当前进度', 'Progress')}
            <span>{xp}</span>
          </div>
          <Meter data={data} />
          <div className={s.pair}>
            {tr('累计经验', 'Total earned')}
            <span>{totalXp}&nbsp;XP</span>
          </div>
          <div className={s.pair}>
            {tr('下一级', 'Next level')}
            <span>{tr('还需 ' + left + '\u00a0XP', left + '\u00a0XP to go')}</span>
          </div>
          <p>
            {tr(
              '每个游戏日，同一物种首次入鉴获得经验。首次发现额外获得 ' + rewards.first + '\u00a0XP。',
              'Earn XP once per species each day. A first discovery adds ' + rewards.first + '\u00a0XP.',
            )}
          </p>
          <div className={s.pair}>
            {tr('普通 · 不常见', 'Common · Uncommon')}
            <span>
              {rewards.common} · {rewards.uncommon}
            </span>
          </div>
          <div className={s.pair}>
            {tr('稀有 · 史诗 · 传说', 'Rare · Epic · Legendary')}
            <span>
              {rewards.rare} · {rewards.epic} · {rewards.legendary}
            </span>
          </div>
          <button type="button" onClick={close}>
            {tr('关闭', 'CLOSE')}
          </button>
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
  const first = week[0]!.date
  const last = week[6]!.date
  const end =
    first.slice(0, 7) === last.slice(0, 7)
      ? String(Number(last.slice(-2))) + tr('日', '')
      : calendar(last, english)
  return (
    <Handheld
      english={english}
      title={tr('连续探索', 'EXPLORATION STREAK')}
      primary={
        <button data-key="neutral" type="button" onClick={back}>
          <Icon name="back" />
          {tr('返回个人资料', 'BACK TO PROFILE')}
        </button>
      }
    >
      <section className={s.streak}>
        <div className={s.badge}>
          <Icon name="spark" />
        </div>
        <h1>{tr('连续探索 ' + streak + '\u00a0天', days(streak, tr) + ' in a row')}</h1>
        <p>{tr('每天入鉴一张卡片，延续探索纪录。', 'Save a card each day to keep exploring.')}</p>
        <div className={s.panel}>
          <div className={s.pair}>
            {tr('当前连续', 'Current streak')}
            <span>{days(streak, tr)}</span>
          </div>
          <div className={s.pair}>
            {tr('历史最高', 'Personal best')}
            <span>{days(longest, tr)}</span>
          </div>
        </div>
        <div className={s.panel}>
          <h2>{tr('最近七天', 'Last seven days')}</h2>
          <ol className={s.week}>
            {week.map(({ date, explored }) => (
              <li key={date}>
                <time dateTime={date} aria-label={calendar(date, english, true)}>
                  {tr('日一二三四五六', 'SMTWTFS')[new Date(date).getUTCDay()]}
                </time>
                <span
                  data-explored={explored}
                  role="img"
                  aria-label={explored ? tr('已探索', 'Explored') : tr('未探索', 'Not explored')}
                >
                  {explored ? <Icon name="check" /> : '–'}
                </span>
              </li>
            ))}
          </ol>
          <small>
            {calendar(first, english)} – {end} · {tr('账号时区', 'Account time')}
          </small>
        </div>
        <small>
          {tr(
            '自动入鉴也计入探索。中断一天后重新计算连续天数，保留历史最高纪录。',
            'Cards saved automatically count too. A missed day resets the current streak, but your best stays.',
          )}
        </small>
      </section>
    </Handheld>
  )
}
