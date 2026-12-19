import { useEffect, useState } from 'react'
import { Handheld } from '../../_ui/handheld'
import { catSrc } from '../../_ui/animal-art'
import form from '../../_ui/form.module.css'
import { AuthNotice } from './auth-notice'
import { authApi } from './client'
import type { usePlayerTabs } from './player-session'
import { Policy, Mail, Lock } from './sign-in-content'
import s from './sign-in.module.css'

type Challenge = { id: string; resendAt: number; expiresAt: number }

export function SignIn({
  tabs,
  english,
  pending,
  error,
  setError,
}: {
  tabs: ReturnType<typeof usePlayerTabs>
  english: boolean
  pending: boolean
  error: string
  setError: (error: string) => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const busy = pending || submitting
  const [email, setEmail] = useState('')
  const [closed, setClosed] = useState(false)
  const [emailValid, setEmailValid] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<Challenge>()
  const [now, setNow] = useState(0)
  const tr = (zh: string, en: string) => (english ? en : zh)
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.resendAt - now) / 1000)) : 0
  const expired = challenge && now >= challenge.expiresAt
  const invalidAddress = !!email && !emailValid
  const notice = invalidAddress
    ? 'invalid_email'
    : expired && (!error || error === 'wrong_code')
      ? 'expired_code'
      : error

  useEffect(() => {
    if (!challenge) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [challenge])

  function resetChallenge() {
    setChallenge(undefined)
    setCode('')
    setError('')
  }

  async function submit(action: 'send' | 'verify') {
    if (busy || !agreed) return
    setSubmitting(true)
    const signal = tabs.beginMutation()
    try {
      if (action === 'send') {
        const { data, error } = await authApi.POST('/v1/player/auth/challenges', {
          signal,
          body: { email, language: english ? 'en' : 'zh', agreed },
        })
        if (error) return setError(error.code)
        setError('')
        const start = Date.now()
        setNow(start)
        setChallenge({
          id: data.challengeId,
          resendAt: start + data.resendAfter * 1000,
          expiresAt: start + data.expiresIn * 1000,
        })
        setCode('')
      } else if (challenge) {
        const verify = () =>
          authApi.POST('/v1/player/auth/sessions', {
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
            body: {
              email,
              challengeId: challenge.id,
              code,
              agreed,
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            },
          })
        const result = navigator.locks
          ? await navigator.locks.request('player-sign-in', { ifAvailable: true }, (lock) =>
              lock ? verify() : undefined,
            )
          : await verify()
        if (signal.aborted) return
        if (!result) return setError('unavailable')
        const { error, response } = result
        if (error) {
          if (error.code === 'expired_code') setChallenge({ ...challenge, expiresAt: 0 })
          if (response.status === 403) resetChallenge()
          if (error.code === 'registration_closed') return setClosed(true)
          return setError(error.code)
        }
        tabs.sessionChanged()
      }
    } catch {
      setError('unavailable')
    } finally {
      setSubmitting(false)
    }
  }

  const alert = <AuthNotice english={english} busy={busy} notice={notice} expired={expired} />
  const signIn = tr('登录', 'SIGN IN')
  const title = challenge ? tr('验证邮箱', 'VERIFY EMAIL') : signIn
  const blocked = ['unavailable', 'forbidden', 'disabled', 'not_admitted'].includes(error)
  if (challenge) {
    const countdown = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
    const wait = tr(countdown + ' 后可重新发送。', 'You can request a new code in ' + countdown + '.')
    const resend = tr('重新发送', 'RESEND CODE')
    return (
      <Handheld
        key="challenge"
        english={english}
        title={title}
        blocked={blocked}
        secondary={
          <button type="button" disabled={busy} onClick={resetChallenge}>
            {tr('修改邮箱', 'Change email')}
          </button>
        }
        primary={
          expired ? (
            <button
              data-key="primary"
              type="button"
              disabled={busy || remaining > 0}
              onClick={() => submit('send')}
            >
              {resend}
              {remaining > 0 && ' · ' + countdown}
            </button>
          ) : (
            <button form="verify" type="submit" disabled={busy || code.length !== 6}>
              {tr('验证登录', 'VERIFY EMAIL')}
            </button>
          )
        }
      >
        <form
          id="verify"
          className={form.form + ' ' + s.form}
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault()
            if (!expired && code.length === 6) void submit('verify')
          }}
        >
          <div className={form.spot} data-expanded={!!expired}>
            <Mail />
            <h1>{tr('请查收邮件', 'Check your inbox')}</h1>
            <p>
              {tr('输入发送到以下邮箱的验证码', 'Enter the code we sent to')}
              <br />
              <span>{email}</span>
            </p>
          </div>
          <section className={form.box + ' ' + s.box}>
            <label className={s.label} htmlFor="code">
              {tr('六位验证码', 'Email code')}
            </label>
            <div className={s.digits}>
              <input
                id="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                disabled={busy || expired}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''))
                  setError('')
                }}
              />
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} aria-hidden>
                  {code[i]}
                </span>
              ))}
            </div>
            {alert}
            {!expired &&
              (remaining > 0 ? (
                <p className={s.sub}>{wait}</p>
              ) : (
                <button
                  type="button"
                  className={s.resend}
                  disabled={busy}
                  onClick={() => submit('send')}
                >
                  {resend}
                </button>
              ))}
          </section>
          <p className={s.sub}>
            {tr(
              '没有收到邮件？请检查垃圾邮件文件夹。',
              'Check your spam folder if you can’t find the message.',
            )}
          </p>
        </form>
      </Handheld>
    )
  }
  function backToSignIn() {
    setClosed(false)
    setEmail('')
    setEmailValid(false)
    setAgreed(false)
    resetChallenge()
  }
  if (error === 'disabled')
    return (
      <Handheld
        key="disabled"
        english={english}
        title={signIn}
        blocked
        secondary={<Policy tr={tr} privacyOnly />}
        primary={
          <button type="button" data-key="neutral" onClick={backToSignIn}>
            {tr('返回登录', 'BACK TO SIGN IN')}
          </button>
        }
      >
        <div className={form.form + ' ' + s.form}>
          <div className={form.spot} data-expanded="true">
            <Lock disabled />
            <h1>{tr('账号已停用', 'Account disabled')}</h1>
            <p>
              {tr(
                '此账号暂时无法登录或进行新扫描。',
                'Sign-in and new scans are unavailable for this account.',
              )}
            </p>
          </div>
          <div className={s.saved}>
            {tr(
              '你的收藏仍然保留。恢复使用后请重新登录查看卡片。',
              'Your collection is still saved. If access is restored, sign in again to see your cards.',
            )}
          </div>
        </div>
      </Handheld>
    )

  const website = process.env.NEXT_PUBLIC_WEBSITE_URL
  const back = website ? (
    <a href={website}>{tr('返回官网', 'Back to website')}</a>
  ) : (
    <button type="button" onClick={backToSignIn}>
      {tr('返回登录', 'Back to sign in')}
    </button>
  )
  const address = (
    <input
      className={s.field}
      id="address"
      type="email"
      required
      autoComplete="email"
      aria-invalid={invalidAddress}
      maxLength={254}
      value={email}
      disabled={busy}
      onChange={(e) => {
        setEmail(e.target.value)
        setEmailValid(e.target.validity.valid && e.target.value.split('@')[1]?.includes('.') === true)
        setError('')
      }}
    />
  )
  return (
    <Handheld
      key={closed ? 'closed' : 'email'}
      english={english}
      title={title}
      blocked={blocked}
      secondary={closed && back}
      primary={
        <button type="submit" form="email" disabled={busy || !agreed || !emailValid}>
          {closed ? (
            tr('发送验证码', 'SEND CODE')
          ) : (
            <>
              <Mail />
              {tr('发送验证码', 'EMAIL ME A CODE')}
            </>
          )}
        </button>
      }
    >
      <form
        id="email"
        className={form.form + ' ' + s.form}
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault()
          if (emailValid && agreed) void submit('send')
        }}
      >
        {closed ? (
          <>
            <div className={form.spot} data-expanded="true">
              <Lock />
              <h1>{tr('暂停注册', 'Registration paused')}</h1>
              <p>{tr('已有账号仍可登录。', 'Existing players can sign in.')}</p>
            </div>
            <section className={form.box + ' ' + s.box}>
              <label className={s.label} htmlFor="address">
                {tr('账号邮箱', 'Account email')}
              </label>
              {address}
              <p className={s.sub}>
                {tr(
                  '仅限成年人。验证码将发送到注册邮箱。',
                  'For adults only. A code will be sent to your registered email.',
                )}
              </p>
              {alert}
            </section>
            <Policy tr={tr} />
          </>
        ) : (
          <>
            <div className={s.art}>
              <img alt={tr('森林中的橘猫', 'Orange cat in a forest')} src={catSrc} />
            </div>
            <div className={s.intro}>
              <h1>{tr('开始探索', 'Start exploring')}</h1>
              <p>
                {tr('仅限成年人。', 'For adults only.')}
                <br />
                {tr('通过邮箱登录或注册。', 'Sign in or register by email.')}
              </p>
              <section className={form.box + ' ' + s.box}>
                <label className={s.label} htmlFor="address">
                  {tr('邮箱地址', 'Email address')}
                </label>
                {address}
                <p className={s.sub}>{tr('我们会发送一次性验证码。', 'We’ll send a one-time code.')}</p>
                <label className={s.agreement}>
                  <input
                    type="checkbox"
                    checked={agreed}
                    disabled={busy}
                    required
                    onChange={(e) => setAgreed(e.target.checked)}
                  />
                  <span>
                    {tr('我已成年并同意用户协议。', 'I am an adult and agree to the Terms of Use.')}
                  </span>
                </label>
                {alert}
              </section>
              <Policy tr={tr} />
            </div>
          </>
        )}
      </form>
    </Handheld>
  )
}
