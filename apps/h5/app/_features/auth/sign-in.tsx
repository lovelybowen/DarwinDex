import { useLayoutEffect, useRef, useState } from 'react'
import { navigate, usePlayerPage } from '../../_lib/player-page'
import { readChallenge, saveChallenge, useChallengeClock, type Challenge } from './login-challenge'
import { Icon } from '@darwindex/ui/icon'
import { Handheld } from '../../_ui/handheld'
import { Forest } from './forest'
import forest from './forest.module.css'
import form from '../../_ui/form.module.css'
import { AuthNotice } from './auth-notice'
import { authApi } from './client'
import { verifyLogin } from './verify-login'
import type { usePlayerTabs } from './player-session'
import { LoginCode } from './login-code'
import inbox from './login-code.module.css'
import { Policy, Mail, Lock } from './sign-in-content'
import s from './sign-in.module.css'

const emptyCode = Array<string>(6).fill('')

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
  const [submitting, setSubmitting] = useState<'send' | 'verify'>()
  const busy = pending || !!submitting
  const [email, setEmail] = useState('')
  const [closed, setClosed] = useState(false)
  const addressInput = useRef<HTMLInputElement>(null)
  const [invalidAddress, setInvalidAddress] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const inFlight = useRef(false)
  const delivery = useRef(0)
  const [digits, setDigits] = useState(emptyCode)
  const retryCode = digits.join('')
  const [challenge, setChallenge] = useState<Challenge>()
  const { now, refresh, remaining, countdown } = useChallengeClock(challenge)
  const page = usePlayerPage()
  const editing = page !== 'verify-email'
  const panel = useRef<HTMLDivElement>(null)
  const previousStep = useRef(editing)
  useLayoutEffect(() => {
    if (previousStep.current === editing) return
    previousStep.current = editing
    panel.current?.firstElementChild?.setAttribute('data-entering', '')
  }, [editing])
  const [restored, setRestored] = useState(false)
  useLayoutEffect(() => {
    const saved = readChallenge()
    if (saved) {
      setChallenge(saved)
      setEmail(saved.email)
      setInvalidAddress(false)
      setAgreed(true)
      refresh()
    }
    setRestored(true)
  }, [])
  useLayoutEffect(() => {
    if (!challenge) {
      if (restored && !editing) navigate(undefined, true)
      return
    }
    setDigits(emptyCode)
    setError('')
    refresh()
    if (!editing) {
      if (!agreed) return navigate(undefined, true)
      setEmail(challenge.email)
      setInvalidAddress(false)
    }
  }, [editing, restored, challenge?.id])
  const tr = (zh: string, en: string) => (english ? en : zh)
  const expired = !editing && challenge && now >= challenge.expiresAt
  const sameAddress = editing && challenge?.email.toLowerCase() === email.trim().toLowerCase()
  const resume = sameAddress && challenge && now < challenge.expiresAt
  const cooling = sameAddress && !resume && remaining > 0
  function validateAddress() {
    const input = addressInput.current
    const valid = input?.validity.valid && input.value.split('@')[1]?.includes('.') === true
    setInvalidAddress(!!email && !valid)
    return valid
  }
  const notice = invalidAddress
    ? 'invalid_email'
    : expired && (!error || error === 'wrong_code')
      ? 'expired_code'
      : error

  function resetChallenge() {
    navigate(undefined, true)
    saveChallenge()
    setChallenge(undefined)
    setDigits(emptyCode)
    setError('')
  }

  async function submit(action: 'send' | 'verify', code = '') {
    if (busy || !agreed || inFlight.current) return
    if (action === 'verify') {
      if (!challenge || !/^\d{6}$/.test(code)) return
      if (Date.now() >= challenge.expiresAt) return refresh()
    }
    inFlight.current = true
    setSubmitting(action)
    const signal = tabs.beginMutation()
    try {
      if (action === 'send') {
        const { data, error } = await authApi.POST('/v1/player/auth/challenges', {
          signal,
          body: { email, language: english ? 'en' : 'zh', agreed },
        })
        if (signal.aborted) return
        if (error) return setError(error.code)
        setError('')
        const start = Date.now()
        refresh()
        const issued = {
          email,
          id: data.challengeId,
          resendAt: start + data.resendAfter * 1000,
          expiresAt: start + data.expiresIn * 1000,
        }
        delivery.current = performance.now()
        saveChallenge(issued)
        setChallenge(issued)
        navigate('verify-email')
        setDigits(emptyCode)
      } else if (challenge) {
        const result = await verifyLogin(challenge, code, agreed, signal)
        if (signal.aborted) return
        if (!result) return setError('unavailable')
        const { error, response } = result
        if (error) {
          if (error.code === 'wrong_code') setDigits(emptyCode)
          if (error.code === 'expired_code') {
            const invalid = { ...challenge, expiresAt: 0 }
            saveChallenge(invalid)
            setChallenge(invalid)
          }
          if (response.status === 403) resetChallenge()
          if (error.code === 'registration_closed') return setClosed(true)
          return setError(error.code)
        }
        tabs.sessionChanged()
      }
    } catch {
      if (!signal.aborted) setError('unavailable')
    } finally {
      inFlight.current = false
      setSubmitting(undefined)
    }
  }

  const alert = (
    <AuthNotice english={english} busy={closed && !!submitting} notice={notice} expired={expired} />
  )
  const signIn = tr('登录', 'SIGN IN')
  const title = (
    <h1 className={forest.title}>
      <Icon name="spark" />
      {tr('开始探索', 'Start exploring')}
      <Icon name="spark" />
    </h1>
  )
  const blocked = ['unavailable', 'forbidden', 'disabled', 'not_admitted'].includes(error)
  const verifying = !editing && !!(challenge || !restored)
  const retry = verifying && !expired && retryCode.length === 6 && error === 'unavailable'
  const waiting = verifying ? !retry && remaining > 0 : cooling
  function actionLabel() {
    if (submitting === 'verify') return tr('正在登录…', 'Signing in…')
    if (submitting === 'send') return tr('正在发送…', 'Sending…')
    if (retry) return tr('重试登录', 'Retry sign-in')
    if (waiting) return tr(countdown + ' 后可重新发送', 'Resend in ' + countdown)
    if (verifying) return tr('重新发送', 'Resend code')
    if (resume) return tr('输入验证码', 'Enter code')
    return tr('发送验证码', closed ? 'SEND CODE' : 'EMAIL ME A CODE')
  }
  function backToSignIn() {
    setClosed(false)
    setEmail('')
    setInvalidAddress(false)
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
            <Icon name="back" />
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
  const emailLabel = closed ? undefined : tr('邮箱', 'Email')
  const address = (
    <input
      className={s.field}
      ref={addressInput}
      id="address"
      onBlur={validateAddress}
      aria-label={emailLabel}
      placeholder={emailLabel}
      type="email"
      required
      autoComplete="email"
      aria-invalid={invalidAddress}
      maxLength={254}
      value={email}
      disabled={busy}
      onChange={(e) => {
        setEmail(e.target.value)
        setInvalidAddress(false)
        setError('')
      }}
    />
  )
  const paused = closed && !verifying
  return (
    <Handheld
      key={paused ? 'closed' : 'forest'}
      english={english}
      title={paused ? signIn : title}
      blocked={blocked}
      secondary={paused && back}
      primary={
        <button
          className={paused ? undefined : forest.send}
          type="submit"
          form="email"
          disabled={pending || !agreed || !email || waiting}
          aria-disabled={busy || undefined}
          aria-live={waiting && !submitting ? 'off' : 'polite'}
        >
          {!paused && <Mail />}
          {actionLabel()}
        </button>
      }
    >
      <form
        id="email"
        noValidate
        data-verifying={verifying}
        className={form.form + ' ' + (paused ? s.form : forest.entry)}
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault()
          if (busy || !agreed || waiting) return
          if (editing && !validateAddress()) return
          if (retry) return void submit('verify', retryCode)
          if (verifying) return void submit('send')
          if (resume && challenge && Date.now() < challenge.expiresAt) {
            navigate('verify-email')
          } else void submit('send')
        }}
      >
        {paused ? (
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
                {tr('验证码将发送到注册邮箱。', 'A code will be sent to your registered email.')}
              </p>
              {alert}
            </section>
            <Policy tr={tr} />
          </>
        ) : (
          <>
            <Forest english={english} delivery={delivery} />
            <div ref={panel} className={forest.panel}>
              {verifying ? (
                <section key="code" className={form.box + ' ' + inbox.page}>
                  <div className={inbox.intro}>
                    <div>
                      <h2 id="code-title">{tr('验证码已发送至', 'Code sent to')}</h2>
                      <span>{email}</span>
                    </div>
                    <button type="button" disabled={busy} onClick={() => navigate()}>
                      {tr('修改邮箱', 'Change email')}
                    </button>
                  </div>
                  <LoginCode
                    digits={digits}
                    english={english}
                    disabled={busy || !!expired}
                    invalid={error === 'wrong_code'}
                    onEdit={(next) => {
                      setError('')
                      setDigits(next)
                      const value = next.join('')
                      if (value.length === 6) void submit('verify', value)
                    }}
                  />
                  <div id="code-hint" className={inbox.hint}>
                    {notice
                      ? alert
                      : tr('没收到？请检查垃圾邮件箱。', 'No email? Check your spam folder.')}
                  </div>
                </section>
              ) : (
                <section key="address" className={form.box + ' ' + s.box}>
                  {address}
                  <Policy tr={tr}>
                    <input
                      id="consent"
                      type="checkbox"
                      aria-labelledby="consent-copy"
                      checked={agreed}
                      disabled={busy}
                      required
                      onChange={(e) => {
                        setAgreed(e.target.checked)
                        if (!e.target.checked) saveChallenge()
                        else if (challenge) saveChallenge(challenge)
                      }}
                    />
                  </Policy>
                  {alert}
                </section>
              )}
            </div>
          </>
        )}
      </form>
    </Handheld>
  )
}
