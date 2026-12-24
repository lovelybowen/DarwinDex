import { navigate, usePlayerPage } from '../../_lib/player-page'
import { About, type DocumentReturn } from './about'
import { AccountDeletion, useDeletionCode, type DeletionChallenge } from './account-deletion'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import type { LanguageCode } from '@darwindex/design/language'
import type { components } from '@darwindex/contracts/player'
import { useFeedback } from '../feedback'
import { Handheld } from '../../_ui/handheld'
import { MetricDisplay, PlayerNavigation, ScanKey } from '../../_ui/navigation'
import { Today } from './today'
import { useScanBalance, useResetClock } from '../scan-balance'
import { useGrowth, Level, Streak, days, calendar } from './growth'
import { Avatar, AvatarPicker, Nickname, type ProfileDraft } from './profile-edit'
import { RareCards } from './profile-cards'
import { useProfile, type ProfileData } from '../profile-data'
import { Icon } from '../../_ui/icon'
import { Dialog, DialogHeading } from '../../_ui/dialog'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './profile.module.css'

const languages = [
  { code: 'zh', lang: 'zh-CN', label: '简体中文' },
  { code: 'en', lang: 'en', label: 'English' },
] as const

type Player = components['schemas']['PlayerSession']['player']
type Props = {
  player: Player
  draft?: ProfileDraft
  rememberDraft: (draft?: ProfileDraft) => void
  language: LanguageCode
  scan: () => void
  dex: () => void
  signIn: () => void
  busy: boolean
  logout: () => void
  deleted: () => void
  challenge?: DeletionChallenge
  setChallenge: (value?: DeletionChallenge) => void
  documentReturn?: DocumentReturn
  setDocumentReturn: (value?: DocumentReturn) => void
  sessionTag?: string
  changeLanguage: (language: LanguageCode) => void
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
      <button type="button" className={s.row} aria-haspopup="dialog" onClick={open}>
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
  draft,
  rememberDraft,
  language,
  scan,
  dex,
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
  const english = language === 'en'
  const feedback = useFeedback()
  const next = <span>›</span>
  const tr = (zh: string, en: string) => (english ? en : zh)
  const growth = useGrowth(player.id, signIn)
  const { data, failed, reload } = growth
  const balance = useScanBalance(player.id, data, signIn)
  const page = usePlayerPage()
  const [detail, setDetail] = useState<'streak' | 'today' | 'language'>()
  const activeDetail = page === 'streak' || page === 'today' ? page : detail
  function closeDetail() {
    setDetail(undefined)
    if (page === 'streak' || page === 'today') navigate('profile', true)
  }
  const [openEditor, setOpenEditor] = useState<'name' | 'avatar' | 'delete' | 'logout'>()
  const avatarRoute = page === 'avatar' || page === 'account-avatar'
  useLayoutEffect(() => setOpenEditor(undefined), [page])
  function closeEditor() {
    rememberDraft()
    setOpenEditor(undefined)
    if (avatarRoute) navigate('profile', true)
  }
  const sameSession = documentReturn?.owner === player.id && documentReturn.tag === sessionTag
  const restore = sameSession ? documentReturn.path : undefined
  useLayoutEffect(() => {
    if (!documentReturn) return
    if (!sameSession) navigate('profile', true)
    setDocumentReturn()
  }, [documentReturn, sameSession, setDocumentReturn])
  function remember(path: string) {
    if (sessionTag) setDocumentReturn({ owner: player.id, tag: sessionTag, path })
  }
  const identity = { playerId: player.id, signIn }
  const delivery = useDeletionCode(identity, english, sessionTag, (value) => {
    setChallenge(value)
    navigate('verify-deletion')
  })
  useLayoutEffect(() => {
    if (page === 'account' || (page === 'verify-deletion' && !challenge)) navigate('profile', true)
  }, [page, challenge])
  const busy = pending || delivery.sending
  const info = useProfile(identity)
  const profile = info.data
  const editor = {
    ...identity,
    english,
    back: closeEditor,
    draft,
    remember: rememberDraft,
    saved: (updated: ProfileData) => {
      info.changed(updated)
      closeEditor()
    },
  }
  const editorDialog =
    profile &&
    (avatarRoute || openEditor === 'avatar' || draft?.kind === 'avatar' ? (
      <AvatarPicker {...editor} profile={profile} />
    ) : openEditor === 'name' || draft?.kind === 'name' ? (
      <Nickname
        {...editor}
        profile={profile}
        email={player.email}
        joined={data && <time dateTime={data.joinedOn}>{calendar(data.joinedOn, english, true)}</time>}
      />
    ) : null)
  const avatar = profile && <Avatar {...identity} english={english} avatar={profile.avatar} />
  if (
    (avatarRoute && !profile && !info.failed) ||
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
          navigate('profile', true)
        }}
        challenge={challenge}
        delivery={delivery}
      />
    )
  if (page === 'about')
    return (
      <About
        tr={tr}
        english={english}
        back={() => navigate('profile')}
        remember={remember}
        restore={restore}
      />
    )
  if (page === 'rare')
    return (
      <RareCards
        {...identity}
        english={english}
        back={() => navigate('profile')}
        dex={dex}
        scan={scan}
        unread={data?.unread ?? false}
        refresh={reload}
      />
    )
  return (
    <Handheld
      english={english}
      title={tr('档案', 'PROFILE')}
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
            <div className={s.player}>
              <button
                type="button"
                className={s.portrait}
                aria-haspopup="dialog"
                onClick={() => setOpenEditor('avatar')}
                aria-label={tr('更换头像', 'Choose avatar')}
                disabled={busy}
              >
                {avatar}
              </button>
              <h1 aria-label={profile.nickname}>
                <button
                  type="button"
                  className={s.edit}
                  onClick={() => setOpenEditor('name')}
                  aria-label={tr('修改昵称', 'Edit nickname') + ' ' + profile.nickname}
                  aria-haspopup="dialog"
                  disabled={busy}
                >
                  <bdi>{profile.nickname}</bdi>
                  <Icon name="pencil" />
                </button>
              </h1>
              {data && <Level data={data} english={english} />}
            </div>
          ) : (
            !info.failed && (
              <ReadFeedback state="loading">{tr('正在读取档案…', 'Loading profile…')}</ReadFeedback>
            )
          )}
          {editorDialog}
          {info.failed && (
            <ReadFeedback state="error" retry={info.reload} label={tr('重新读取档案', 'Retry profile')}>
              {tr('未能读取档案。', 'Could not load your profile.')}
            </ReadFeedback>
          )}
          {!profile && data && <Level data={data} english={english} />}
        </div>
        {data ? (
          <div className={s.panel}>
            <button
              className={s.row}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setDetail('streak')}
            >
              <Icon name="spark" />
              {tr('连续探索', 'Streak')}
              <span>{days(data.streak, tr)}</span>›
            </button>
            <Scans
              open={() => {
                setDetail('today')
                reload()
              }}
              data={{ ...data, ...balance }}
              english={english}
            />
            {activeDetail === 'streak' && (
              <Streak data={data} tr={tr} english={english} back={closeDetail} />
            )}
            {activeDetail === 'today' && (
              <Today
                {...identity}
                english={english}
                growth={growth}
                balance={
                  balance ?? {
                    ...data,
                    remaining: data.dailyRemaining + data.extraRemaining,
                    used: data.today?.used,
                  }
                }
                close={closeDetail}
              />
            )}
          </div>
        ) : failed ? (
          <div className={s.panel}>
            <ReadFeedback state="error" retry={reload} label={tr('重试', 'Retry')}>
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
            aria-haspopup="dialog"
            onClick={() => setDetail('language')}
          >
            <Icon name="globe" />
            {tr('语言', 'Language')}
            <span>{languages.find((option) => option.code === language)?.label}</span>
            <b aria-hidden="true">›</b>
          </button>
          <button type="button" className={s.row} disabled={busy} onClick={() => feedback.open()}>
            <Icon name="feedback" />
            {tr('反馈', 'Feedback')}
            {next}
          </button>
          <button type="button" className={s.row} onClick={() => navigate('about')}>
            <Icon name="info" />
            {tr('关于 DarwinDex', 'About DarwinDex')}
            {next}
          </button>
          <button
            className={s.row}
            type="button"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => setOpenEditor('logout')}
          >
            <Icon name="logout" />
            {tr('退出登录', 'Sign out')}
          </button>
        </div>
        {activeDetail === 'language' && (
          <Dialog
            className={s.dialog + ' ' + s.growthDialog}
            aria-labelledby="language-title"
            onDismiss={closeDetail}
          >
            <DialogHeading id="language-title" english={english} close={closeDetail}>
              {tr('选择语言', 'Choose language')}
            </DialogHeading>
            <div className={s.languages}>
              {languages.map(({ code, lang, label }) => (
                <button
                  key={code}
                  type="button"
                  lang={lang}
                  className={s.row}
                  aria-pressed={code === language}
                  onClick={() => {
                    changeLanguage(code)
                    closeDetail()
                  }}
                >
                  {label}
                  {code === language && <Icon name="check" />}
                </button>
              ))}
            </div>
          </Dialog>
        )}
        {openEditor === 'logout' && (
          <Dialog
            className={s.dialog + ' ' + s.confirm}
            aria-labelledby="logout-title"
            busy={busy}
            dismissOnBackdrop
            onDismiss={closeEditor}
          >
            <DialogHeading id="logout-title" close={closeEditor} busy={busy} english={english}>
              {tr('退出登录？', 'Sign out?')}
            </DialogHeading>
            <div className={s.details}>
              <p>
                {tr(
                  '退出后，需要重新登录才能继续探索。你的图鉴和探索记录会保留。',
                  'You’ll need to sign back in to keep exploring. Your Dex and progress will be saved.',
                )}
              </p>
              <div className={s.confirmActions}>
                <button type="button" className={s.save} disabled={busy} onClick={closeEditor}>
                  {tr('取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  className={s.save + ' ' + s.logout}
                  disabled={busy}
                  onClick={() => {
                    closeEditor()
                    logout()
                  }}
                >
                  {tr('退出登录', 'Sign out')}
                </button>
              </div>
            </div>
          </Dialog>
        )}
        {notice}
        <button
          className={s.deleteAccount}
          type="button"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => {
            delivery.clearError()
            setOpenEditor('delete')
          }}
        >
          {tr('注销账号', 'Delete account')}
        </button>
        {openEditor === 'delete' && (
          <Dialog
            className={s.dialog + ' ' + s.confirm}
            aria-labelledby="delete-title"
            busy={busy}
            onDismiss={closeEditor}
          >
            <DialogHeading id="delete-title" close={closeEditor} busy={busy} english={english}>
              {tr('注销账号', 'Delete account')}
            </DialogHeading>
            <div className={s.details}>
              <p>
                {tr(
                  '注销后，图鉴、卡片和原照将被永久删除，无法恢复。',
                  'Deleting your account permanently removes your Dex, cards and original photos.',
                )}
              </p>
              <p>
                {tr(
                  '验证码将发送至以下邮箱。验证后仍可取消。',
                  'We’ll send a code to this address. You can still cancel after verification.',
                )}
                <bdi className={s.recipient}>{player.email}</bdi>
              </p>
              {delivery.notice}
              <div className={s.confirmActions}>
                <button className={s.save} type="button" disabled={busy} onClick={closeEditor}>
                  {tr('取消', 'Cancel')}
                </button>
                <button className={s.save} type="button" disabled={busy} onClick={delivery.send}>
                  {tr('发送验证码', 'Send code')}
                </button>
              </div>
            </div>
          </Dialog>
        )}
      </section>
    </Handheld>
  )
}
