'use client'

import action from '@darwindex/ui/action.module.css'
import { useState, useEffect, useRef } from 'react'
import { api, useAdminSession } from './session'

const primary = `primary ${action.primary}`

type Translate = (en: string, zh: string) => string
export default function Admin() {
  const { view, entered, logout, setView } = useAdminSession()
  const [zh, setZh] = useState(false)
  const t: Translate = (en, cn) => (zh ? cn : en)
  const language = (
    <button
      type="button"
      className="language"
      aria-label={t('Switch to Chinese', '切换到英语')}
      onClick={() => setZh(!zh)}
    >
      {t('English', '简体中文')} ▾
    </button>
  )
  const heading = (title: string) => (
    <div className="row">
      <h1>{title}</h1>
      {language}
    </div>
  )
  return (
    <main lang={zh ? 'zh-CN' : 'en'}>
      <div className="entry">
        <div className="brand" role="img" aria-label="DarwinDex" />
        {view === 'login' ? (
          <Login t={t} zh={zh} entered={entered} heading={heading(t('Admin sign-in', '管理员登录'))} />
        ) : (
          <section className="panel" aria-live="polite">
            {typeof view === 'object' ? (
              <>
                {heading(t('Admin workspace', '管理工作区'))}
                <p>{view.email}</p>
                <button className={primary} onClick={logout}>
                  {t('Sign out', '退出登录')}
                </button>
              </>
            ) : view === 'revoked' ? (
              <>
                <h1>{t('Access no longer available', '管理权限已失效')}</h1>
                <p>
                  {t(
                    'Your administrator access has changed. You have been signed out of this workspace.',
                    '你的管理员权限已变更，已退出工作区。',
                  )}
                </p>
                <div className="note warn">
                  {t(
                    'The last action was not submitted. No data was changed.',
                    '上次操作未提交，数据没有变更。',
                  )}
                </div>
                <button className={primary} onClick={() => setView('login')}>
                  {t('Return to admin sign-in', '返回管理员登录')}
                </button>
                <div className="row">
                  <small>
                    {t('Only authorized email accounts can sign in.', '仅限已授权邮箱登录。')}
                  </small>
                  <small>{language}</small>
                </div>
              </>
            ) : view === 'offline' || view === 'logoutFailed' ? (
              <>
                {heading(t('Admin sign-in', '管理员登录'))}
                <p role="alert">
                  {view === 'offline'
                    ? t('Unable to check access. Please retry.', '无法核验权限，请重试。')
                    : t(
                        'Sign-out was not confirmed. Retry to end this session.',
                        '退出未完成，请重试以结束会话。',
                      )}
                </p>
                <button
                  className={primary}
                  onClick={view === 'logoutFailed' ? logout : () => setView('checking')}
                >
                  {t('Retry', '重试')}
                </button>
              </>
            ) : (
              <p>{t('Please wait…', '请稍候…')}</p>
            )}
          </section>
        )}
      </div>
    </main>
  )
}

function Login({
  t,
  zh,
  entered,
  heading,
}: {
  t: Translate
  zh: boolean
  entered: ReturnType<typeof useAdminSession>['entered']
  heading: React.ReactNode
}) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<{ id: string; resend: number; expires: number }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(0)
  const address = useRef<HTMLInputElement>(null)
  const digits = useRef<HTMLInputElement>(null)
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.resend - now) / 1000)) : 0
  const errors: Record<string, string> = {
    invalid_request: t('Check the email address and code.', '请检查邮箱地址和验证码。'),
    forbidden: t('This email is not authorized for Admin.', '该邮箱没有管理权限。'),
    rate_limited: t('Please wait before requesting another code.', '发送过于频繁，请稍后重试。'),
    unavailable: t('Service unavailable. Please try again.', '服务暂不可用，请重试。'),
    wrong_code: t(
      'Incorrect code. Check the six digits and try again.',
      '验证码错误，请核对六位数字后重试。',
    ),
    expired_code: t('This code has expired. Request a new code.', '验证码已失效，请重新发送。'),
  }
  const expired = challenge && now >= challenge.expires
  const error =
    expired && !['forbidden', 'rate_limited', 'unavailable'].includes(message)
      ? errors.expired_code
      : errors[message]
  useEffect(() => {
    if (!challenge) return
    digits.current?.focus()
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [challenge])
  async function send() {
    if (busy || remaining) return
    setBusy(true)
    try {
      const { data, error } = await api.POST('/v1/admin/auth/challenges', {
        body: { email, language: zh ? 'zh' : 'en' },
        signal: AbortSignal.timeout(15000),
      })
      if (!data) {
        setMessage(error?.code ?? 'unavailable')
        return
      }
      const start = Date.now()
      setNow(start)
      setChallenge({
        id: data.challengeId,
        resend: start + data.resendAfter * 1000,
        expires: start + data.expiresIn * 1000,
      })
      setCode('')
      setMessage(challenge ? 'sent' : '')
    } catch {
      setMessage('unavailable')
    } finally {
      setBusy(false)
    }
  }
  async function verify() {
    if (!challenge || busy) return
    setBusy(true)
    try {
      const { data, error } = await api.POST('/v1/admin/auth/sessions', {
        body: { email, code, challengeId: challenge.id },
        signal: AbortSignal.timeout(15000),
      })
      if (!data) {
        setMessage(error?.code ?? 'unavailable')
        digits.current?.select()
        return
      }
      entered(data)
    } catch {
      setMessage('unavailable')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault()
        void (challenge ? verify() : send())
      }}
    >
      {heading}
      <p>{t('Only designated administrators can sign in.', '仅限指定管理员登录。')}</p>
      <label>
        {t('Administrator email', '管理员邮箱')}
        <input
          ref={address}
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          readOnly={!!challenge || busy}
          onChange={(e) => {
            setEmail(e.target.value)
            setMessage('')
          }}
        />
      </label>
      {challenge && (
        <label>
          {t('Email code', '邮箱验证码')}
          <input
            ref={digits}
            className="code"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            pattern="[0-9]{6}"
            value={code}
            readOnly={busy}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, ''))
              if (message !== 'sent') setMessage('')
            }}
          />
        </label>
      )}
      {(challenge || error) && (
        <small>
          {error ? (
            <span role="alert">{error}</span>
          ) : message === 'sent' ? (
            t('A new code was sent. Use the latest email.', '验证码已重新发送，请查看最新邮件。')
          ) : remaining ? (
            t(`A new code will be available in ${remaining} seconds.`, `${remaining} 秒后可重新发送。`)
          ) : (
            t('You can request a new code.', '现在可以重新发送。')
          )}
        </small>
      )}
      <button className={primary} disabled={busy || (challenge ? code.length !== 6 : !email.trim())}>
        {busy
          ? t('Please wait…', '请稍候…')
          : challenge
            ? t('Verify and sign in', '验证并登录')
            : t('Send code', '发送验证码')}
      </button>
      <div className="note">
        {t('Only authorized accounts can sign in.', '仅已授权的账号可以登录。')}
      </div>
      {challenge && (
        <div className="row">
          <button type="button" disabled={busy || remaining > 0} onClick={send}>
            {t('Send new code', '重新发送')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setChallenge(undefined)
              setCode('')
              setMessage('')
              address.current?.select()
            }}
          >
            {t('Change email', '更换邮箱')}
          </button>
        </div>
      )}
    </form>
  )
}
