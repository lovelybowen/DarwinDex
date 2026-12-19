import { useEffect, useRef, useState } from 'react'
import type { paths } from '@darwindex/contracts/player'
import { playerApi, EmailCode, Lock, AuthNotice } from '../auth'
import type { Identity } from '../profile-data'
import { Handheld } from '../../_ui/handheld'
import form from '../../_ui/form.module.css'
import s from './account-deletion.module.css'

export type DeletionChallenge = {
  owner: string
  tag?: string
  id: string
  resendAt: number
  review?: Review
}
type Review =
  paths['/v1/player/account/deletion-verifications']['post']['responses'][200]['content']['application/json']

function DeletionNotice({ english, busy, error }: { english: boolean; busy: boolean; error: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (error) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  if (!busy && !error) return null
  return (
    <div ref={ref}>
      <AuthNotice english={english} busy={busy} notice={error} />
    </div>
  )
}

export function useDeletionCode(
  { playerId, signIn }: Identity,
  english: boolean,
  tag: string | undefined,
  opened: (value: DeletionChallenge) => void,
) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function send() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setSending(true)
    setError('')
    try {
      const { data, error } = await playerApi.POST('/v1/player/account/deletion-challenges', {
        params: { header: { 'x-player-id': playerId } },
        body: { language: english ? 'en' : 'zh' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      })
      if (controller.signal.aborted) return
      if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
      if (!data) return setError(error?.code ?? 'unavailable')
      opened({
        owner: playerId,
        tag,
        id: data.challengeId,
        resendAt: Date.now() + 1000 * data.resendAfter,
      })
    } catch {
      if (!controller.signal.aborted) setError('unavailable')
    } finally {
      active.current = null
      setSending(false)
    }
  }
  return {
    send,
    sending,
    opened,
    notice: <DeletionNotice english={english} busy={sending} error={error} />,
  }
}

type Props = Identity & {
  english: boolean
  email: string
  deleted: () => void
  back: () => void
  challenge: DeletionChallenge
  delivery: ReturnType<typeof useDeletionCode>
}

export function AccountDeletion({
  playerId,
  english,
  email,
  deleted,
  back,
  signIn,
  challenge,
  delivery,
}: Props) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [code, setCode] = useState('')
  const { review } = challenge
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const active = useRef<AbortController | null>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const [now, setNow] = useState(Date.now)
  const remaining = Math.max(0, Math.ceil((challenge.resendAt - now) / 1000))
  const busy = pending || delivery.sending
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (review) {
      keep.current?.focus({ preventScroll: true })
      return
    }
    if (!remaining) return
    const timer = window.setTimeout(() => setNow(Date.now()), 1000)
    return () => clearTimeout(timer)
  }, [review, remaining, now])
  async function submit(decision?: 'keep' | 'delete') {
    if (busy || active.current) return
    const controller = new AbortController()
    active.current = controller
    const options = {
      params: { header: { 'x-player-id': playerId } },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    }
    setPending(true)
    setError('')
    try {
      if (review && decision) {
        const { error, response } = await playerApi.POST('/v1/player/account/deletions', {
          ...options,
          body: { confirmation: review.confirmation, decision },
        })
        if (controller.signal.aborted) return
        if (response.status === 204) return decision === 'keep' ? back() : deleted()
        if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
        if (error?.code === 'expired_code') {
          if (decision === 'keep') return back()
          delivery.opened({ ...challenge, review: undefined })
          setCode('')
          setNow(Date.now())
        }
        setError(error?.code ?? 'unavailable')
      } else if (!review && !decision) {
        const { data, error } = await playerApi.POST('/v1/player/account/deletion-verifications', {
          ...options,
          body: { challengeId: challenge.id, code },
        })
        if (controller.signal.aborted) return
        if (error?.code === 'unauthorized' || error?.code === 'forbidden') return signIn()
        if (!data) return setError(error?.code ?? 'unavailable')
        delivery.opened({ ...challenge, review: data })
        setCode('')
      }
    } catch {
      if (!controller.signal.aborted) setError('unavailable')
    } finally {
      active.current = null
      setPending(false)
    }
  }
  const notice = <DeletionNotice english={english} busy={pending} error={error} />
  if (review)
    return (
      <Handheld
        key="review"
        english={english}
        title={tr('注销账号', 'DELETE ACCOUNT')}
        primary={
          <>
            <button ref={keep} data-key="main" disabled={busy} onClick={() => submit('keep')}>
              {tr('保留我的账号', 'KEEP MY ACCOUNT')}
            </button>
            <button className={s.danger} disabled={busy} onClick={() => submit('delete')}>
              {tr('注销账号', 'Delete account')}
            </button>
          </>
        }
      >
        <div className={form.form + ' ' + s.content}>
          <div className={form.spot}>
            <svg viewBox="0 0 20 20" aria-hidden data-disabled="true">
              <path
                fillRule="evenodd"
                d="M8 1H12V4H14V7H16V11H18V14H20V18H0V14H2V11H4V7H6V4H8ZM9 6V12H11V6ZM9 14V16H11V14Z"
              />
            </svg>
            <h1>{tr('确认注销账号？', 'Delete your account?')}</h1>
            <p>
              {tr(
                '确认后，所有设备将同时退出登录。此操作无法撤销。',
                'You’ll lose access on every device immediately. This can’t be undone.',
              )}
            </p>
          </div>
          <section className={form.box}>
            <h2>{tr('将删除', 'What will be removed')}</h2>
            <p>
              {tr(
                '你的账号、卡片、原照、已保存的地点和头像。',
                'Your account, cards, original photos, saved locations and avatar.',
              )}
            </p>
            <p className={s.sub}>
              {tr(
                `预计在 ${review.cleanupHours} 小时内清理在线数据，${review.backupDays} 天内清理备份。`,
                `Cleanup targets: online data within ${review.cleanupHours} hours and rolling backups within ${review.backupDays} days.`,
              )}
            </p>
          </section>
          <div className={s.warning}>
            {tr('已分享的图片无法撤回。', 'We can’t recall images you’ve already shared.')}
          </div>
          {notice}
        </div>
      </Handheld>
    )
  const wait = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
  return (
    <Handheld
      english={english}
      title={tr('验证邮箱', 'VERIFY EMAIL')}
      primary={
        <>
          <button data-key="main" disabled={busy || code.length !== 6} onClick={() => submit()}>
            {tr('验证邮箱', 'VERIFY CODE')}
          </button>
          <button disabled={busy} onClick={back}>
            {tr('取消', 'Cancel')}
          </button>
        </>
      }
    >
      <div className={form.form + ' ' + s.content}>
        <div className={form.spot}>
          <Lock />
          <h1>{tr('验证你的身份', 'Confirm your identity')}</h1>
          <p>
            {tr('请输入发送至以下邮箱的验证码', 'Enter the code we sent to')}
            <br />
            <span>{email}</span>
          </p>
        </div>
        <section
          className={form.box}
          onFocusCapture={(event) => {
            if (event.target instanceof HTMLInputElement)
              event.target.scrollIntoView({ block: 'center' })
          }}
        >
          <EmailCode
            english={english}
            disabled={busy}
            code={code}
            change={(value) => {
              setCode(value)
              setError('')
            }}
          />
          {notice}
          {delivery.notice}
          {remaining ? (
            <p className={s.sub}>
              {tr(wait + ' 后可重新发送。', 'You can request a new code in ' + wait + '.')}
            </p>
          ) : (
            <button
              className={s.resend}
              disabled={busy}
              onClick={() => {
                setError('')
                setCode('')
                void delivery.send()
              }}
            >
              {tr('重新发送', 'RESEND CODE')}
            </button>
          )}
        </section>
        <div className={s.info}>
          {tr(
            '验证不会注销账号。下一步仍可取消。',
            'Verification alone won’t delete your account. You can still cancel on the next screen.',
          )}
        </div>
      </div>
    </Handheld>
  )
}
