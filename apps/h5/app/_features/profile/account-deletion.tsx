import { useEffect, useRef, useState } from 'react'
import type { paths } from '@darwindex/contracts/player'
import { playerApi, EmailCode, AuthNotice } from '../auth'
import type { Identity } from '../profile-data'
import { Handheld } from '../../_ui/handheld'
import { Icon } from '../../_ui/icon'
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
    clearError: () => setError(''),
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
  const [digits, setDigits] = useState(() => Array<string>(6).fill(''))
  const code = digits.join('')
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
          setDigits(Array<string>(6).fill(''))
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
        setDigits(Array<string>(6).fill(''))
      }
    } catch {
      if (!controller.signal.aborted) setError('unavailable')
    } finally {
      active.current = null
      setPending(false)
    }
  }
  const notice = <DeletionNotice english={english} busy={pending} error={error} />
  const heading = (
    <div className={s.heading}>
      {review ? (
        <Icon name="warning" />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 32 26" shapeRendering="crispEdges">
          <path fill="var(--edge)" d="M0 2h32v24H0z" />
          <path fill="var(--info)" d="M2 4h28v20H2z" />
          <path fill="var(--policy-link)" d="M2 4h28v4h-4v3h-4v3h-4v2h-4v-2h-4v-3H6V8H2z" />
          <path
            fill="var(--edge)"
            d="M2 7h4v3h4v3h4v3h4v-3h4v-3h4V7h4v3h-4v3h-4v3h-4v3h-4v-3h-4v-3H6v-3H2z"
          />
          <path fill="var(--gold)" d="M13 13h6v2h2v4h-2v2h-6v-2h-2v-4h2z" />
        </svg>
      )}
      <h1 aria-current="step">
        {review ? tr('最终确认', 'Final review') : tr('验证邮箱', 'Verify email')}
      </h1>
      <span>{review ? '2 / 2' : '1 / 2'}</span>
    </div>
  )
  if (review)
    return (
      <Handheld
        key="review"
        english={english}
        title={tr('注销账号', 'DELETE ACCOUNT')}
        primary={
          <>
            <button className={s.danger} disabled={busy} onClick={() => submit('delete')}>
              {tr('注销账号', 'Delete account')}
            </button>
            <button ref={keep} data-key="main" disabled={busy} onClick={() => submit('keep')}>
              {tr('保留我的账号', 'KEEP MY ACCOUNT')}
            </button>
          </>
        }
      >
        <div className={form.form + ' ' + s.content}>
          <section className={form.box}>
            {heading}
            <bdi className={s.email}>{email}</bdi>
            <p className={s.warning}>
              {tr(
                '注销后，所有设备将立即退出，账号无法恢复。',
                'You’ll be signed out everywhere. Deletion is permanent.',
              )}
            </p>
            <h2>{tr('将永久删除', 'What you’ll lose')}</h2>
            <p>
              {tr(
                '账号、图鉴、卡片、原照、保存的地点和头像。',
                'Your account, Dex, cards, original photos, saved locations and avatar.',
              )}
            </p>
            <dl className={s.timeline}>
              <div>
                <dt>{tr('预计清理在线数据', 'Online data')}</dt>
                <dd>{tr(`${review.cleanupHours} 小时内`, `Within ${review.cleanupHours} hours`)}</dd>
              </div>
              <div>
                <dt>{tr('预计清理备份', 'Backups')}</dt>
                <dd>{tr(`${review.backupDays} 天内`, `Within ${review.backupDays} days`)}</dd>
              </div>
            </dl>
          </section>
          <p className={s.note}>{tr('已分享的图片无法撤回。', 'Shared images can’t be recalled.')}</p>
          {notice}
        </div>
      </Handheld>
    )
  const wait = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
  return (
    <Handheld
      english={english}
      title={tr('注销账号', 'DELETE ACCOUNT')}
      primary={
        <div className={s.verifyActions}>
          <button type="button" data-key="neutral" disabled={busy} onClick={back}>
            {tr('取消', 'Cancel')}
          </button>
          <button
            type="button"
            data-key="main"
            disabled={busy || code.length !== 6}
            onClick={() => submit()}
          >
            {tr('验证邮箱', 'VERIFY CODE')}
          </button>
        </div>
      }
    >
      <div className={form.form + ' ' + s.content}>
        <section
          className={form.box}
          onFocusCapture={(event) => {
            if (event.target instanceof HTMLInputElement)
              event.target.scrollIntoView({ block: 'nearest' })
          }}
        >
          {heading}
          <p id="code-hint" className={s.sent}>
            {tr('验证码已发送至', 'We sent a code to')}
          </p>
          <bdi className={s.email}>{email}</bdi>
          <div className={s.code}>
            <strong id="code-title">{tr('六位验证码', 'Email code')}</strong>
            <EmailCode
              english={english}
              disabled={busy}
              invalid={error === 'wrong_code'}
              digits={digits}
              onEdit={(value) => {
                setDigits(value)
                setError('')
              }}
            />
            {remaining ? (
              <p className={s.countdown}>{tr(wait + ' 后重发', 'Resend in ' + wait)}</p>
            ) : (
              <button
                className={s.resend}
                disabled={busy}
                onClick={() => {
                  setError('')
                  setDigits(Array<string>(6).fill(''))
                  void delivery.send()
                }}
              >
                {tr('重新发送', 'RESEND CODE')}
              </button>
            )}
          </div>
          {notice}
          {delivery.notice}
        </section>
        <p className={s.note}>
          <Icon name="shield" />
          {tr(
            '验证不会注销账号。下一步仍可取消。',
            'Verification won’t delete your account. You can still cancel.',
          )}
        </p>
      </div>
    </Handheld>
  )
}
