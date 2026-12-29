import { Card, CardHeader, CardContent } from '../../_ui/base/card'
import { Field, FieldGroup, FieldLabel } from '../../_ui/base/field'
import { Input } from '../../_ui/base/input'
import { Button } from '../../_ui/base/button'
import { useState, useEffect, useRef } from 'react'
import { api, useAdminSession } from './session'
import css from './code.module.css'

export { api, useAdminSession }

type Translate = (en: string, zh: string) => string

export function Login({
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
  const [[start, end], setSelection] = useState<[number, number]>([0, 0])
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
  function changeCode(input: HTMLInputElement) {
    const value = input.value.replace(/\D/g, '')
    const position = Math.min(input.selectionStart ?? value.length, value.length)
    setCode(value)
    setSelection([position, position])
    if (message !== 'sent') setMessage('')
    void verify(value)
  }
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
      setSelection([0, 0])
      setMessage(challenge ? 'sent' : '')
    } catch {
      setMessage('unavailable')
    } finally {
      setBusy(false)
    }
  }
  async function verify(nextCode: string) {
    if (!challenge || busy || nextCode.length !== 6) return
    setBusy(true)
    try {
      const { data, error } = await api.POST('/v1/admin/auth/sessions', {
        body: { email, code: nextCode, challengeId: challenge.id },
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
    <Card className="overflow-visible bg-transparent shadow-none ring-0 [--card-spacing:--spacing(6)] py-0">
      <CardHeader className="px-0">{heading}</CardHeader>
      <CardContent className="px-0">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void (challenge ? verify(code) : send())
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="admin-email">{t('Email', '邮箱')}</FieldLabel>
              <Input
                ref={address}
                id="admin-email"
                className="h-12"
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
            </Field>
            {challenge && (
              <Field>
                <label>
                  {t('Email code', '邮箱验证码')}
                  <span className={css.digits}>
                    <input
                      ref={digits}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      value={code}
                      readOnly={busy}
                      aria-invalid={!!expired || message === 'wrong_code'}
                      aria-describedby={error ? 'code-error' : undefined}
                      onChange={(e) => changeCode(e.currentTarget)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text').replace(/\D/g, '')
                        if (busy || pasted.length !== 6) return
                        e.preventDefault()
                        e.currentTarget.setRangeText(pasted, 0, code.length, 'end')
                        changeCode(e.currentTarget)
                      }}
                      onSelect={({ currentTarget }) =>
                        setSelection([
                          currentTarget.selectionStart ?? 0,
                          currentTarget.selectionEnd ?? 0,
                        ])
                      }
                    />
                    {Array.from({ length: 6 }, (_, i) => (
                      <span
                        key={i}
                        aria-hidden
                        data-active={
                          start === end ? i === Math.min(start, code.length, 5) : i >= start && i < end
                        }
                      >
                        {code[i]}
                      </span>
                    ))}
                  </span>
                </label>
              </Field>
            )}
            {(challenge || error) && (
              <small>
                {error ? (
                  <span role="alert" id="code-error">
                    {error}
                  </span>
                ) : message === 'sent' ? (
                  t('A new code was sent. Use the latest email.', '验证码已重新发送，请查看最新邮件。')
                ) : remaining ? (
                  t(
                    `A new code will be available in ${remaining} seconds.`,
                    `${remaining} 秒后可重新发送。`,
                  )
                ) : (
                  t('You can request a new code.', '现在可以重新发送。')
                )}
              </small>
            )}
            {(!challenge || busy || (code.length === 6 && message === 'unavailable')) && (
              <Button size="lg" className="min-h-12" type="submit" disabled={busy || !email.trim()}>
                {busy
                  ? t('Please wait…', '请稍候…')
                  : challenge
                    ? t('Retry', '重试')
                    : t('Send code', '发送验证码')}
              </Button>
            )}
            {challenge && (
              <div className="row">
                <Button variant="ghost" type="button" disabled={busy || remaining > 0} onClick={send}>
                  {t('Send new code', '重新发送')}
                </Button>
                <Button
                  variant="ghost"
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
                </Button>
              </div>
            )}
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
