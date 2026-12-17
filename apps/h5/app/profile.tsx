import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import { Handheld } from './handheld'
import { api } from './player-session'
import { Avatar, AvatarPicker, Nickname, RareCards } from './profile-edit'
import { useProfile, type ProfileData } from './profile-client'
import { Icon } from './viewfinder'
import scanner from './scanner.module.css'
import s from './profile.module.css'

type Summary = components['schemas']['GrowthSummary']
type Player = components['schemas']['PlayerSession']['player']
type Translate = (zh: string, en: string) => string

function useGrowth(playerId: string, signIn: () => void) {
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
      <span style={{ width: (100 * data.progress) / data.nextLevelXp + '%' }} />
    </span>
  )
}

function Level({ data, tr }: { data: Summary; tr: Translate }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { progress, nextLevelXp, level, totalXp, rewards } = data
  const left = nextLevelXp - progress
  const xp = progress + ' / ' + nextLevelXp + '\u00a0XP'
  return (
    <>
      <button
        className={s.level}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          const panel = dialog.current!
          panel.showModal()
          const close = panel.querySelector('button')!
          if (close.matches(':focus-visible')) close.scrollIntoView({ block: 'nearest' })
          else panel.scrollTop = 0
        }}
      >
        <span className={s.pair}>
          <span>LV.&nbsp;{level}</span>
          <span>{xp} ›</span>
        </span>
        <Meter data={data} />
      </button>
      <dialog className={s.dialog} aria-labelledby="level-title" ref={dialog}>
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
        <button type="button" onClick={() => dialog.current?.close()}>
          {tr('关闭', 'CLOSE')}
        </button>
      </dialog>
    </>
  )
}

function days(n: number, tr: Translate) {
  return tr(n + '\u00a0天', n + (n === 1 ? '\u00a0day' : '\u00a0days'))
}
// Server dates are already local calendar days. Do not apply the device's offset again.
function calendar(date: string, english: boolean, year = false) {
  return new Date(date).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
    timeZone: 'UTC',
    year: year ? 'numeric' : undefined,
    month: 'short',
    day: 'numeric',
  })
}
function Streak({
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

type Props = {
  player: Player
  english: boolean
  scan: () => void
  dex: () => void
  collected: () => void
  signIn: () => void
  busy: boolean
  logout: () => void
  changeLanguage: () => void
  notice: ReactNode
}

export function Profile({
  player,
  english,
  scan,
  dex,
  collected,
  signIn,
  busy,
  logout,
  changeLanguage,
  notice,
}: Props) {
  const tr: Translate = (zh, en) => (english ? en : zh)
  const { data, failed, reload } = useGrowth(player.id, signIn)
  const [history, setHistory] = useState(false)
  const [account, setAccount] = useState(false)
  const [editing, edit] = useState<'name' | 'avatar' | 'rare'>()
  const identity = { playerId: player.id, signIn }
  const info = useProfile(identity)
  const profile = info.data
  const editor = {
    ...identity,
    english,
    back: () => edit(undefined),
    saved: (updated: ProfileData) => {
      info.changed(updated)
      edit(undefined)
    },
  }
  const nameEditor = editing === 'name' && profile ? <Nickname {...editor} profile={profile} /> : null
  const avatar = profile && <Avatar {...identity} english={english} avatar={profile.avatar} />
  if (editing === 'avatar' && profile) return <AvatarPicker {...editor} profile={profile} />
  if (editing === 'rare')
    return (
      <RareCards {...editor} dex={dex} scan={scan} unread={data?.unread ?? false} refresh={reload} />
    )
  if (account && profile)
    return (
      <Handheld
        english={english}
        title={tr('账号', 'ACCOUNT')}
        primary={
          <button data-key="neutral" type="button" onClick={() => setAccount(false)} disabled={busy}>
            {tr('返回个人资料', 'BACK TO PROFILE')}
          </button>
        }
      >
        <section className={s.account}>
          <div className={s.panel + ' ' + s.identity}>
            {avatar}
            <div>
              <h1>{profile.nickname}</h1>
              <span>{player.email}</span>
            </div>
          </div>
          <div className={s.panel}>
            <button className={s.row} onClick={() => edit('name')} disabled={busy}>
              {tr('修改昵称', 'Edit nickname')}
              <span>›</span>
            </button>
            <button className={s.row} onClick={() => edit('avatar')} disabled={busy}>
              {tr('选择头像', 'Choose avatar')}
              <span>›</span>
            </button>
          </div>
          <small>{tr('已在此设备登录。', 'Signed in on this device.')}</small>
          <button className={s.signOut} type="button" onClick={logout} disabled={busy}>
            {tr('退出登录', 'SIGN OUT')}
          </button>
          {notice}
          {nameEditor}
        </section>
      </Handheld>
    )
  if (history && data)
    return <Streak data={data} tr={tr} english={english} back={() => setHistory(false)} />
  return (
    <Handheld
      english={english}
      title={tr('个人资料', 'PROFILE')}
      blocked={failed}
      secondary={
        <nav className={scanner.nav}>
          <button
            type="button"
            data-key="side"
            disabled={busy}
            className={data?.unread ? scanner.unread : undefined}
            aria-description={data?.unread ? tr('有新收藏', 'New collection') : undefined}
            onClick={dex}
          >
            <Icon name="grid" />
            {tr('图鉴', 'DEX')}
          </button>
          <div className={scanner.display}>
            {tr('等级', 'LEVEL')}
            <strong>{data ? 'LV.\u00a0' + data.level : '—'}</strong>
          </div>
          <button type="button" data-key="side" aria-current="page" disabled={busy} onClick={reload}>
            <Icon name="profile" />
            {tr('个人资料', 'PROFILE')}
          </button>
        </nav>
      }
      primary={
        <button data-key="main" type="button" disabled={busy} onClick={scan}>
          <Icon name="camera" />
          {tr('扫描', 'SCAN')}
        </button>
      }
    >
      <section className={s.profile}>
        <div className={s.panel}>
          {profile ? (
            <div className={s.identity}>
              <button
                type="button"
                className={s.portrait}
                onClick={() => edit('avatar')}
                aria-label={tr('选择头像', 'Choose avatar')}
                disabled={busy}
              >
                {avatar}
              </button>
              <div>
                <h1>{profile.nickname}</h1>
                <button type="button" className={s.edit} onClick={() => edit('name')} disabled={busy}>
                  {tr('编辑资料 ›', 'Edit profile ›')}
                </button>
                {data && (
                  <small>
                    {tr('加入日期 ', 'Joined ')}
                    <time dateTime={data.joinedOn}>{calendar(data.joinedOn, english, true)}</time>
                  </small>
                )}
              </div>
            </div>
          ) : (
            !info.failed && <p role="status">{tr('正在读取个人资料…', 'Loading profile…')}</p>
          )}
          {nameEditor}
          {info.failed && (
            <>
              <p role="alert">{tr('未能读取个人资料。', 'Could not load your profile.')}</p>
              <button type="button" className={s.retry} onClick={info.reload}>
                {tr('重新读取资料', 'Retry profile')}
              </button>
            </>
          )}
          {data && <Level data={data} tr={tr} />}
        </div>
        {data ? (
          <>
            <div className={s.stats}>
              <button type="button" className={s.panel} onClick={collected} disabled={busy}>
                <Icon name="paw" />
                <strong>{data.species}</strong>
                {tr('物种', 'Species')}
              </button>
              <button type="button" className={s.panel} onClick={() => edit('rare')} disabled={busy}>
                <Icon name="gem" />
                <strong>{data.rare}</strong>
                {tr('稀有及以上', 'Rare')}
              </button>
              <button type="button" className={s.panel} onClick={collected} disabled={busy}>
                <Icon name="book" />
                <strong>{data.cards}</strong>
                {tr('卡片', 'Cards')}
              </button>
            </div>
            <div className={s.panel}>
              <button className={s.row} type="button" onClick={() => setHistory(true)}>
                <Icon name="spark" />
                {tr('连续探索', 'Streak')}
                <span>{days(data.streak, tr)}</span>›
              </button>
              <div className={s.row}>
                <Icon name="camera" />
                {tr('今日扫描', 'Today’s scans')}
                <span>
                  {tr('剩余 ', '')}
                  {data.dailyRemaining} / {data.allowance}
                  {data.extraRemaining ? ' + ' + data.extraRemaining : ''}
                  {tr('', ' left')}
                </span>
              </div>
            </div>
          </>
        ) : failed ? (
          <div className={s.panel}>
            <p role="alert">{tr('无法读取成长记录。', 'Could not load your progress.')}</p>
            <button className={s.retry} type="button" onClick={reload}>
              {tr('重试', 'Retry')}
            </button>
          </div>
        ) : (
          <p role="status">{tr('正在读取成长记录…', 'Loading progress…')}</p>
        )}
        <div className={s.panel}>
          <button
            type="button"
            className={s.row}
            aria-label={tr('English', '简体中文')}
            onClick={changeLanguage}
          >
            {tr('语言', 'Language')}
            <span lang={english ? 'zh-CN' : 'en'}>{tr('English', '简体中文')}</span>›
          </button>
          <button
            className={s.row + ' ' + s.accountLink}
            type="button"
            onClick={() => setAccount(true)}
            disabled={busy || !profile}
          >
            {tr('账号', 'Account')}
            <span>{player.email}</span>›
          </button>
          <div className={s.row}>
            {tr('游戏时区', 'Game time zone')}
            <span>{player.timeZone}</span>
          </div>
          <button className={s.row} type="button" disabled={busy} onClick={logout}>
            {tr('退出登录', 'Sign out')}
          </button>
          {notice}
        </div>
      </section>
    </Handheld>
  )
}
