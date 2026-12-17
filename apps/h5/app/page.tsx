'use client'

import { prefersChinese, saveLanguage } from '@darwindex/design/language'
import { useEffect, useRef, useState, useCallback } from 'react'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'
import { ScanFlow } from './scan-flow'
import { Handheld } from './handheld'
import { Fox, Policy, Mail, Lock } from './sign-in-content'
import s from './sign-in.module.css'

const api = createFetch<paths>({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  credentials: 'include',
  cache: 'no-store',
})
type Player = components['schemas']['Player']
type Challenge = { id: string; resendAt: number; expiresAt: number }

// Remount on a shared-cookie change so an old tab cannot retain private state
// or display a late reply from the previous session.
export default function PlayerEntry() {
  const events = useRef<BroadcastChannel | null>(null)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('player-session') : null
    events.current = channel
    if (channel) channel.onmessage = () => refresh((n) => n + 1)
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh((n) => n + 1)
    }
    window.addEventListener('pageshow', restore)
    return () => {
      channel?.close()
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  return <SignIn key={revision} notifyTabs={() => events.current?.postMessage('changed')} />
}

function SignIn({ notifyTabs }: { notifyTabs: () => void }) {
  const [english, setEnglish] = useState(false)
  const [player, setPlayer] = useState<Player>()
  const [screen, setScreen] = useState<'scanner' | 'dex' | 'profile'>('scanner')
  const [returning, setReturning] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [closed, setClosed] = useState(false)
  const [emailValid, setEmailValid] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<Challenge>()
  const [now, setNow] = useState(0)
  const tr = (zh: string, en: string) => (english ? en : zh)
  const messages: Record<string, string> = {
    invalid_email: tr('请输入有效的邮箱地址。', 'Enter a valid email address.'),
    invalid_request: tr('请检查输入后重试。', 'Check your entry and try again.'),
    wrong_code: tr('验证码错误，请重新输入。', 'Incorrect code. Try again.'),
    expired_code: tr('验证码已失效，请重新发送。', 'Code expired. Request a new one.'),
    not_admitted: tr(
      '未通过成年或地区准入核验，无法注册或扫描。',
      'You do not meet the eligibility requirements for registration or scanning.',
    ),
    rate_limited: tr('发送过于频繁，请稍后再试。', 'Too many requests. Try again in a minute.'),
  }
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.resendAt - now) / 1000)) : 0
  const expired = challenge && now >= challenge.expiresAt
  const invalidAddress = !!email && !emailValid
  const notice = invalidAddress
    ? 'invalid_email'
    : expired && (!error || error === 'wrong_code')
      ? 'expired_code'
      : error

  useEffect(() => {
    setEnglish(!prefersChinese())
    const controller = new AbortController()
    api
      .GET('/v1/player/session', { signal: controller.signal })
      .then(({ data, response }) => {
        if (data) setPlayer(data.player)
        else if (response.status !== 401) setError('unavailable')
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('unavailable')
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false)
      })
    return () => {
      controller.abort()
    }
  }, [])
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

  async function submit(action: 'send' | 'verify' | 'logout') {
    if (busy) return
    setBusy(true)
    try {
      if (action === 'logout') {
        const result = await api.DELETE('/v1/player/session')
        if (!result.response.ok) return setError('logout')
        setError('')
        setPlayer(undefined)
        setScreen('scanner')
        setReturning(false)
        notifyTabs()
      } else if (action === 'send' && agreed) {
        const { data, error } = await api.POST('/v1/player/auth/challenges', {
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
      } else if (action === 'verify' && challenge && agreed) {
        const { data, error, response } = await api.POST('/v1/player/auth/sessions', {
          body: {
            email,
            challengeId: challenge.id,
            code,
            agreed,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
        })
        if (error) {
          if (error.code === 'expired_code') setChallenge({ ...challenge, expiresAt: 0 })
          if (response.status === 403) resetChallenge()
          if (error.code === 'registration_closed') return setClosed(true)
          return setError(error.code)
        }
        backToSignIn()
        setPlayer(data.player)
        notifyTabs()
      }
    } catch {
      setError(action === 'logout' ? 'logout' : 'unavailable')
    } finally {
      setBusy(false)
    }
  }

  const alert = busy ? (
    <p role="status">{tr('正在处理，请稍候。', 'Please wait…')}</p>
  ) : (
    notice && (
      <p role="alert">
        {expired && notice !== 'expired_code' && <>{messages.expired_code} </>}
        {messages[notice] ??
          (notice === 'logout'
            ? tr('未能确认退出，请重试。', 'Sign-out not confirmed. Retry.')
            : tr('服务暂不可用，请稍后重试。', 'Service unavailable. Try again later.'))}
      </p>
    )
  )
  const expireSession = useCallback(() => {
    setPlayer(undefined)
    setReturning(false)
    setScreen('scanner')
  }, [])
  const signIn = tr('登录', 'SIGN IN')
  const title = challenge ? tr('验证邮箱', 'VERIFY EMAIL') : signIn
  const blocked = ['unavailable', 'forbidden', 'disabled', 'not_admitted'].includes(error)
  if (player && screen === 'scanner')
    return (
      <ScanFlow
        playerId={player.id}
        signIn={expireSession}
        english={english}
        returning={returning}
        navigate={(destination, live) => {
          if (live) setReturning(true)
          setScreen(destination)
        }}
      />
    )
  const backToCamera = (
    <button
      type="button"
      data-key={screen === 'dex' ? 'neutral' : undefined}
      disabled={busy}
      onClick={() => setScreen('scanner')}
    >
      {tr('返回取景', 'Back to scanner')}
    </button>
  )
  if (player && screen === 'dex')
    return (
      <Handheld english={english} title={tr('图鉴', 'DEX')} primary={backToCamera}>
        <section className={s.profile}>
          <h1>{tr('图鉴', 'Dex')}</h1>
          <p>{tr('图鉴浏览暂未开放。', 'Dex browsing is not available yet.')}</p>
          <button type="button" onClick={() => setScreen('profile')}>
            {tr('个人资料', 'Profile')}
          </button>
        </section>
      </Handheld>
    )
  if (player)
    return (
      <Handheld
        english={english}
        title={tr('个人资料', 'PROFILE')}
        blocked={error === 'logout'}
        secondary={backToCamera}
        primary={
          <button data-key="neutral" type="button" disabled={busy} onClick={() => submit('logout')}>
            {tr('退出登录', 'Sign out')}
          </button>
        }
      >
        <section className={s.profile}>
          <Fox label={tr('像素狐狸', 'Pixel fox')} />
          <h1>{player.nickname}</h1>
          <p>{player.email}</p>
          <p>
            {tr('游戏时区', 'Game time zone')} · {player.timeZone}
          </p>
          <button
            lang={english ? 'zh-CN' : 'en'}
            onClick={() => {
              saveLanguage(english ? 'zh' : 'en')
              setEnglish(!english)
            }}
          >
            {tr('English', '简体中文')}
          </button>
          {alert}
        </section>
      </Handheld>
    )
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
          className={s.form}
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault()
            if (!expired && code.length === 6) void submit('verify')
          }}
        >
          <div className={s.spot} data-expanded={!!expired}>
            <Mail />
            <h1>{tr('请查收邮件', 'Check your inbox')}</h1>
            <p>
              {tr('输入发送到以下邮箱的验证码', 'Enter the code we sent to')}
              <br />
              <span>{email}</span>
            </p>
          </div>
          <section className={s.box}>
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
        <div className={s.form}>
          <div className={s.spot} data-expanded="true">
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
        className={s.form}
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault()
          if (emailValid && agreed) void submit('send')
        }}
      >
        {closed ? (
          <>
            <div className={s.spot} data-expanded="true">
              <Lock />
              <h1>{tr('暂停注册', 'Registration paused')}</h1>
              <p>{tr('已有账号仍可登录。', 'Existing players can sign in.')}</p>
            </div>
            <section className={s.box}>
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
              <img alt={tr('森林中的橘猫', 'Orange cat in a forest')} src="/sign-in-cat.webp" />
            </div>
            <div className={s.intro}>
              <h1>{tr('开始探索', 'Start exploring')}</h1>
              <p>
                {tr('仅限成年人。', 'For adults only.')}
                <br />
                {tr('通过邮箱登录或注册。', 'Sign in or register by email.')}
              </p>
              <section className={s.box}>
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
