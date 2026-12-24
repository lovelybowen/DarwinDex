import { navigate, usePlayerPage } from '../../_lib/player-page'
import { About, Documents, type DocumentReturn } from './about'
import { AccountDeletion, useDeletionCode, type DeletionChallenge } from './account-deletion'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import type { components } from '@darwindex/contracts/player'
import { useFeedback } from '../feedback'
import { Handheld } from '../../_ui/handheld'
import { MetricDisplay, PlayerNavigation, ScanKey } from '../../_ui/navigation'
import { Today } from './today'
import { ScanDisplay, useScanBalance, useResetClock } from '../scan-balance'
import { useGrowth, Level, Streak, days, calendar } from './growth'
import { Avatar, AvatarPicker, Nickname } from './profile-edit'
import { RareCards } from './profile-cards'
import { useProfile, type ProfileData } from '../profile-data'
import { Icon } from '../../_ui/icon'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './profile.module.css'

type Player = components['schemas']['PlayerSession']['player']
type Props = {
  player: Player
  english: boolean
  scan: () => void
  dex: () => void
  collected: () => void
  signIn: () => void
  busy: boolean
  logout: () => void
  deleted: () => void
  challenge?: DeletionChallenge
  setChallenge: (value?: DeletionChallenge) => void
  documentReturn?: DocumentReturn
  setDocumentReturn: (value?: DocumentReturn) => void
  sessionTag?: string
  changeLanguage: () => void
  notice: ReactNode
}

function Scans({
  data,
  english,
  open,
}: {
  open: () => void
  data: components['schemas']['GrowthSummary']
  english: boolean
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const clock = useResetClock(data.resetAt, data.serverTime)
  const { dailyRemaining, extraRemaining, allowance } = data
  return (
    <>
      <button type="button" className={s.row} onClick={open}>
        <Icon name="camera" />
        {tr('今日扫描', 'Today’s scans')}
        <span>
          {tr('剩余 ', '')}
          {extraRemaining ? dailyRemaining + extraRemaining : dailyRemaining + ' / ' + allowance}
          {tr('', ' left')}
        </span>
        ›
      </button>
      {extraRemaining > 0 && (
        <>
          <div className={s.row}>
            {tr('每日免费次数', 'Daily scans left')}
            <span>
              {dailyRemaining} / {allowance}
            </span>
          </div>
          <div className={s.row}>
            {tr('当日补发次数', 'Extra scans left')}
            <span>{extraRemaining}</span>
          </div>
          <div className={s.row}>
            {tr('距离重置', 'Daily reset in')}
            <span>{clock}</span>
          </div>
        </>
      )}
    </>
  )
}

export function Profile({
  player,
  english,
  scan,
  dex,
  collected,
  signIn,
  busy: pending,
  logout,
  deleted,
  challenge,
  setChallenge,
  sessionTag,
  documentReturn,
  setDocumentReturn,
  changeLanguage,
  notice,
}: Props) {
  const feedback = useFeedback()
  const next = <span>›</span>
  const tr = (zh: string, en: string) => (english ? en : zh)
  const growth = useGrowth(player.id, signIn)
  const { data, failed, reload } = growth
  const balance = useScanBalance(player.id, data, signIn)
  const page = usePlayerPage()
  const account = page === 'account' || page === 'account-avatar'
  const [nameOpen, setNameOpen] = useState(false)
  const editing = page === 'account-avatar' ? 'avatar' : page
  useLayoutEffect(() => setNameOpen(false), [page])
  function edit(target?: 'name' | 'avatar' | 'rare' | 'today' | 'about') {
    setNameOpen(target === 'name')
    if (target === 'name' || nameOpen) return
    if (account) navigate(target ? 'account-avatar' : 'account')
    else navigate(target ?? 'profile')
  }
  const sameSession = documentReturn?.owner === player.id && documentReturn.tag === sessionTag
  const restore = sameSession ? documentReturn.path : undefined
  useLayoutEffect(() => {
    if (!documentReturn) return
    if (!sameSession) navigate('profile', true)
    setDocumentReturn()
  }, [documentReturn, sameSession, setDocumentReturn])
  function remember(source: DocumentReturn['source'], path: string) {
    if (sessionTag) setDocumentReturn({ owner: player.id, tag: sessionTag, source, path })
  }
  const identity = { playerId: player.id, signIn }
  const delivery = useDeletionCode(identity, english, sessionTag, (value) => {
    setChallenge(value)
    navigate('verify-deletion')
  })
  useLayoutEffect(() => {
    if (page === 'verify-deletion' && !challenge) navigate('account', true)
  }, [page, challenge])
  const busy = pending || delivery.sending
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
  const nameEditor = nameOpen && profile ? <Nickname {...editor} profile={profile} /> : null
  const avatar = profile && <Avatar {...identity} english={english} avatar={profile.avatar} />
  if (
    ((account || editing === 'avatar') && !profile && !info.failed) ||
    ((page === 'today' || page === 'streak') && !data && !failed)
  )
    return <ReadFeedback state="loading">{tr('正在加载…', 'Loading…')}</ReadFeedback>
  if (challenge && page === 'verify-deletion')
    return (
      <AccountDeletion
        {...identity}
        english={english}
        email={player.email}
        deleted={deleted}
        back={() => {
          setChallenge()
          navigate('account', true)
        }}
        challenge={challenge}
        delivery={delivery}
      />
    )
  if (editing === 'about')
    return <About tr={tr} english={english} back={editor.back} remember={remember} restore={restore} />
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
          <button data-key="neutral" type="button" onClick={() => navigate('profile')} disabled={busy}>
            <Icon name="back" />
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
              {next}
            </button>
            <button className={s.row} onClick={() => edit('avatar')} disabled={busy}>
              {tr('选择头像', 'Choose avatar')}
              {next}
            </button>
          </div>
          <small>{tr('已在此设备登录。', 'Signed in on this device.')}</small>
          <button className={s.signOut} type="button" onClick={logout} disabled={busy}>
            {tr('退出登录', 'SIGN OUT')}
          </button>
          <div className={s.panel}>
            <button className={s.deleteAccount} onClick={delivery.send} disabled={busy}>
              {tr('注销账号', 'Delete account')} <span aria-hidden>›</span>
            </button>
            <small>
              {tr('须重新验证邮箱，再确认注销。', 'Requires a new email code and final confirmation.')}
            </small>
          </div>
          {delivery.notice}
          {notice}
          {nameEditor}
        </section>
      </Handheld>
    )
  if (editing === 'today' && data) {
    const current = balance ?? {
      ...data,
      remaining: data.dailyRemaining + data.extraRemaining,
      used: data.today?.used,
    }
    return (
      <Today
        {...identity}
        english={english}
        growth={growth}
        balance={current}
        scan={scan}
        navigation={
          <PlayerNavigation english={english} unread={data.unread} dex={dex} profile={editor.back}>
            <ScanDisplay english={english} balance={current} />
          </PlayerNavigation>
        }
      />
    )
  }
  if (page === 'streak' && data)
    return <Streak data={data} tr={tr} english={english} back={() => navigate('profile')} />
  return (
    <Handheld
      english={english}
      title={tr('个人资料', 'PROFILE')}
      blocked={failed}
      secondary={
        <PlayerNavigation
          english={english}
          current="profile"
          unread={data?.unread}
          dex={dex}
          profile={reload}
          busy={busy}
        >
          <MetricDisplay label={tr('等级', 'LEVEL')} pending={!data && !failed}>
            {data ? 'LV.\u00a0' + data.level : '—'}
          </MetricDisplay>
        </PlayerNavigation>
      }
      primary={<ScanKey english={english} scan={scan} busy={busy} />}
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
            !info.failed && (
              <ReadFeedback state="loading">{tr('正在读取个人资料…', 'Loading profile…')}</ReadFeedback>
            )
          )}
          {nameEditor}
          {info.failed && (
            <ReadFeedback
              state="error"
              className={s.retry}
              retry={info.reload}
              label={tr('重新读取资料', 'Retry profile')}
            >
              {tr('未能读取个人资料。', 'Could not load your profile.')}
            </ReadFeedback>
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
              <button className={s.row} type="button" onClick={() => navigate('streak')}>
                <Icon name="spark" />
                {tr('连续探索', 'Streak')}
                <span>{days(data.streak, tr)}</span>›
              </button>
              <Scans
                open={() => {
                  edit('today')
                  reload()
                }}
                data={{ ...data, ...balance }}
                english={english}
              />
            </div>
          </>
        ) : failed ? (
          <div className={s.panel}>
            <ReadFeedback state="error" className={s.retry} retry={reload} label={tr('重试', 'Retry')}>
              {tr('无法读取成长记录。', 'Could not load your progress.')}
            </ReadFeedback>
          </div>
        ) : (
          <ReadFeedback state="loading">{tr('正在读取成长记录…', 'Loading progress…')}</ReadFeedback>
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
          <button type="button" className={s.row} disabled={busy} onClick={() => feedback.open()}>
            {tr('反馈', 'Feedback')}
            {next}
          </button>
          <button
            className={s.row + ' ' + s.accountLink}
            type="button"
            onClick={() => navigate('account')}
            disabled={busy || !profile}
          >
            {tr('账号', 'Account')}
            <span>{player.email}</span>›
          </button>
          <Documents tr={tr} remember={remember} restore={restore} />
          <button type="button" className={s.row} onClick={() => edit('about')}>
            {tr('关于 DarwinDex', 'About DarwinDex')}
            {next}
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
