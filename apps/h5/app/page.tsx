'use client'

import { useEffect, useRef, useState } from 'react'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'
import { Fox, Policy } from './sign-in-content'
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
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<Challenge>()
  const [now, setNow] = useState(0)
  const [policy, setPolicy] = useState('')
  const tr = (zh: string, en: string) => (english ? en : zh)
  const messages: Record<string, string> = {
    invalid_request: tr('请检查输入后重试。', 'Check your entry and try again.'),
    wrong_code: tr('验证码错误，请重新输入。', 'Incorrect code. Try again.'),
    expired_code: tr('验证码已失效，请重新发送。', 'Code expired. Request a new one.'),
    registration_closed: tr(
      '新注册已关闭。已有账号仍可登录。',
      'Registration is closed. Existing players can still sign in.',
    ),
    disabled: tr('此账号已停用。请联系管理员。', 'Account disabled. Contact support.'),
    not_admitted: tr(
      '未通过成年或地区准入核验，无法注册或扫描。',
      'You do not meet the eligibility requirements for registration or scanning.',
    ),
    rate_limited: tr('发送过于频繁，请稍后再试。', 'Too many requests. Try again in a minute.'),
  }
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.resendAt - now) / 1000)) : 0
  const expired = challenge && now >= challenge.expiresAt
  const notice = expired && (!error || error === 'wrong_code') ? 'expired_code' : error

  useEffect(() => {
    const preferred = document.cookie.match(/(?:^|; )darwindex_language=(zh|en)(?:;|$)/)?.[1]
    setEnglish(preferred ? preferred === 'en' : !navigator.language.toLowerCase().startsWith('zh'))
    const update = () => setPolicy(location.hash.slice(1))
    update()
    window.addEventListener('hashchange', update)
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
      window.removeEventListener('hashchange', update)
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
    setError('')
    try {
      if (action === 'logout') {
        const result = await api.DELETE('/v1/player/session')
        if (!result.response.ok) return setError('logout')
        setPlayer(undefined)
        notifyTabs()
      } else if (action === 'send' && agreed) {
        const { data, error } = await api.POST('/v1/player/auth/challenges', {
          body: { email, language: english ? 'en' : 'zh', agreed },
        })
        if (error) return setError(error.code)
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
          return setError(error.code)
        }
        resetChallenge()
        setAgreed(false)
        setEmail('')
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
        {messages[notice] ??
          (notice === 'logout'
            ? tr('未能确认退出，请重试。', 'Sign-out not confirmed. Retry.')
            : tr('服务暂不可用，请稍后重试。', 'Service unavailable. Try again later.'))}
      </p>
    )
  )
  return (
    <main className={s.shell} lang={english ? 'en' : 'zh-CN'}>
      {policy === 'privacy' || policy === 'terms' ? (
        <Policy privacy={policy === 'privacy'} tr={tr} />
      ) : player ? (
        <section>
          <Fox label={tr('像素狐狸', 'Pixel fox')} />
          <h1>{player.nickname}</h1>
          <p>{player.email}</p>
          <p>
            {tr('游戏时区', 'Game time zone')} · {player.timeZone}
          </p>
          <h2>{tr('取景器', 'Scanner')}</h2>
          <p>
            {tr(
              '相机暂未开放。扫描会提交一张照片用于识别与绘图。入鉴后原照保留至删卡或删号。授权管理员可查阅原照，访问会留痕。',
              'Camera unavailable. Scanning submits one photo for identification and illustration. Saved originals stay until card or account deletion. Authorized administrators can view originals. Access is logged.',
            )}
          </p>
          <button
            lang={english ? 'zh-CN' : 'en'}
            onClick={() => {
              document.cookie = `darwindex_language=${english ? 'zh' : 'en'}; Path=/; Max-Age=31536000; SameSite=Lax`
              setEnglish(!english)
            }}
          >
            {tr('English', '简体中文')}
          </button>
          {alert}
          <button type="button" disabled={busy} onClick={() => submit('logout')}>
            {tr('退出登录', 'Sign out')}
          </button>
        </section>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(challenge ? 'verify' : 'send')
          }}
          aria-busy={busy}
        >
          {challenge ? (
            <>
              <h1>{tr('验证邮箱', 'Verify email')}</h1>
              <p>
                {tr('验证码已发送至', 'Code sent to')} <strong>{email}</strong>
              </p>
              <label>
                {tr('六位验证码', '6-digit code')}
                <input
                  key="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={code}
                  disabled={busy || expired}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, ''))
                    setError('')
                  }}
                />
              </label>
              <p>
                {tr(
                  '验证码 10 分钟内有效。请使用最新一封邮件中的验证码。',
                  'Use the latest code within 10 minutes.',
                )}
              </p>
              {alert}
              <button className={s.primary} disabled={busy || expired || code.length !== 6}>
                {tr('验证登录', 'Verify code')}
              </button>
              <button type="button" disabled={busy || remaining > 0} onClick={() => submit('send')}>
                {tr('重新发送', 'Resend code')}
                {remaining > 0 ? ' · ' + remaining + 's' : ''}
              </button>
              <button type="button" disabled={busy} onClick={resetChallenge}>
                {tr('修改邮箱', 'Change email')}
              </button>
            </>
          ) : (
            <>
              <h1>{tr('邮箱登录', 'Email sign-in')}</h1>
              <p>
                {tr(
                  '仅限符合所在地区准入条件的成年人。首次验证通过后自动创建账号。',
                  'For eligible adults only. Your first successful verification creates your account.',
                )}
              </p>
              <label>
                {tr('邮箱地址', 'Email address')}
                <input
                  key="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  disabled={busy}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setError('')
                  }}
                />
              </label>
              <label className={s.agreement}>
                <input
                  type="checkbox"
                  checked={agreed}
                  disabled={busy}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                {tr(
                  '我已成年，已阅读隐私政策并同意用户协议。',
                  'I am an adult, have read the Privacy Policy and agree to the Terms of Use.',
                )}
              </label>
              <nav>
                <a href="#privacy">{tr('隐私政策', 'Privacy Policy')}</a>
                <a href="#terms">{tr('用户协议', 'Terms of Use')}</a>
              </nav>
              {alert}
              <button className={s.primary} disabled={!agreed || busy || !email.trim()}>
                {tr('发送验证码', 'Send code')}
              </button>
            </>
          )}
        </form>
      )}
    </main>
  )
}
