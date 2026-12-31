import { missingValue } from '../../_lib/display'
import { useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { X } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { DialogFooter } from '../../_ui/base/dialog'
import { Modal } from '../../_ui/modal'
import { FieldGroup, Field, FieldLabel, FieldError } from '../../_ui/base/field'
import { Textarea } from '../../_ui/base/textarea'
import { Input } from '../../_ui/base/input'
import { useGrant, type Result } from './use-grant'
import { stamp } from '../../_lib/stamp'
import type { WorkspaceProps } from '../../_ui/workspace-nav'

type Player = components['schemas']['AdminPlayer']
export function Grant({
  player: p,
  t,
  operator,
  recheck,
  reload,
  updated,
  person,
  back,
}: Pick<WorkspaceProps, 't' | 'recheck'> & {
  player: Player
  operator: string
  person: React.ReactNode
  back: () => void
  reload: () => void
  updated: (data: Result) => void
}) {
  const { id, balance: b } = p
  const trigger = useRef<HTMLButtonElement>(null)
  const repeat = p.grants > 0
  const { phase, set, submit } = useGrant(id, repeat, recheck, updated)
  const [count, change] = useState('2')
  const [reason, write] = useState('')
  const [invalid, warn] = useState(false)
  const quantity = Number(count)
  const valid = /^[1-9]\d*$/.test(count) && quantity <= 2147483647 - b.remaining
  const expiry = stamp(b.resetAt, true) + ' UTC'
  const busy = phase.kind === 'busy'
  function close() {
    if (busy) return
    if (phase.kind === 'changed') reload()
    trigger.current?.focus()
    set({ kind: 'closed' })
  }
  function confirm() {
    if (!reason.trim() || !valid) return warn(true)
    const requestId = crypto.randomUUID()
    void submit(requestId, {
      requestId,
      operator,
      reason: reason.trim(),
      quantity,
      before: b.remaining,
      resetAt: b.resetAt,
    })
  }
  const scans = (n: number) => n + t(n === 1 ? ' scan' : ' scans', ' 次')
  const saved = phase.kind === 'saved' ? phase : undefined
  const amount = (
    <Input
      id="quantity"
      aria-describedby={valid ? undefined : 'quantity-error'}
      inputMode="numeric"
      aria-label={t('Extra scans', '补发次数')}
      value={count}
      disabled={busy}
      aria-invalid={!valid}
      onChange={(e) => change(e.target.value)}
    />
  )
  const why = {
    value: reason,
    maxLength: 500,
    disabled: busy,
    required: true,
    'aria-describedby':
      phase.kind === 'invalid' || (invalid && !reason.trim()) ? 'reason-error' : undefined,
    'aria-invalid': phase.kind === 'invalid' || (invalid && !reason.trim()),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (phase.kind === 'invalid') set({ kind: 'edit' })
      write(e.target.value)
    },
  }
  function panel(title: string, children: React.ReactNode, dismiss = close) {
    return (
      <Modal title={title} close={dismiss} finalFocus={false} className="sm:max-w-lg">
        {children}
      </Modal>
    )
  }
  return (
    <div className="admin-ui">
      <Button
        size="lg"
        ref={trigger}
        onClick={() => {
          write('')
          change('2')
          warn(false)
          set({ kind: 'edit' })
        }}
      >
        {t('Grant scans', '补发次数')}
      </Button>
      {(phase.kind === 'edit' || phase.kind === 'invalid' || busy) &&
        panel(
          repeat
            ? t('Grant again to ' + p.nickname + '?', '再次补发给' + p.nickname + '？')
            : t('Grant scans for today', '补发今日次数'),
          <>
            {person}
            <FieldGroup>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field>
                  <span className="font-medium">{t('Available now', '当前余额')}</span>
                  <span>{scans(b.remaining)}</span>
                </Field>
                <Field data-invalid={!valid}>
                  <FieldLabel htmlFor="quantity">{t('Extra scans', '补发次数')}</FieldLabel>
                  {amount}
                </Field>
                <Field>
                  <FieldLabel htmlFor="balance">{t('New balance', '补发后余额')}</FieldLabel>
                  {repeat ? (
                    <output id="balance">{valid ? scans(b.remaining + quantity) : missingValue}</output>
                  ) : (
                    <Input
                      id="balance"
                      readOnly
                      value={valid ? scans(b.remaining + quantity) : missingValue}
                    />
                  )}
                </Field>
              </div>
              {!valid && (
                <FieldError id="quantity-error">
                  {t(
                    'Enter a positive whole number within the balance limit.',
                    '请确认补发次数，需大于 0。',
                  )}
                </FieldError>
              )}
              <Field data-invalid={why['aria-invalid']}>
                <FieldLabel htmlFor="reason">{t('Reason · required', '补发说明 *')}</FieldLabel>
                {repeat ? (
                  <Input
                    id="reason"
                    {...why}
                    placeholder={t('Why is another grant needed?', '请输入再次补发的说明')}
                  />
                ) : (
                  <Textarea id="reason" {...why} rows={3} />
                )}
                {phase.kind === 'invalid' && (
                  <FieldError id="reason-error">
                    {t(
                      'Remove links, coordinates and login details from the reason.',
                      '补发说明中请勿包含链接、坐标或登录信息。',
                    )}
                  </FieldError>
                )}
                {invalid && !reason.trim() && (
                  <FieldError id="reason-error">
                    {t('Enter a reason for this grant.', '请输入本次补发说明。')}
                  </FieldError>
                )}
              </Field>
            </FieldGroup>
            <div className="rounded-lg bg-muted/50 p-3 text-muted-foreground">
              {operator} · {t('Expires ', '失效时间 ')}
              {expiry}
              <br />
              {t('The daily limit and platform budget stay the same.', '每日额度和平台预算保持不变。')}
            </div>
            <DialogFooter>
              <Button variant="outline" data-cancel disabled={busy} onClick={close}>
                {t('Cancel', '取消')}
              </Button>
              <Button disabled={busy || !valid || why['aria-invalid']} onClick={confirm}>
                {busy
                  ? t('Checking…', '正在核对…')
                  : t(
                      'Grant ' + (valid ? scans(quantity) : 'scans'),
                      '补发' + (valid ? scans(quantity) : '次数'),
                    )}
              </Button>
            </DialogFooter>
          </>,
        )}
      {phase.kind === 'unknown' &&
        panel(
          t('Check the original grant', '核对原补发结果'),
          <>
            <p role="alert">
              {phase.retry
                ? t(
                    'No grant found. Retry with the same request ID?',
                    '未查到补发记录，用原请求编号重试？',
                  )
                : t(
                    'No receipt yet. Check this request before granting again.',
                    '尚未收到回执，请先核对原请求。',
                  )}
            </p>
            <small>{phase.requestId}</small>
            <DialogFooter>
              <Button data-cancel variant="outline" disabled={phase.checking} onClick={back}>
                {t('Back to users', '返回用户页')}
              </Button>
              <Button
                disabled={phase.checking}
                onClick={() => void submit(phase.requestId, phase.retry ? phase.command : undefined)}
              >
                {phase.checking
                  ? t('Checking…', '正在核对…')
                  : phase.retry
                    ? t('Retry original grant', '重试原补发')
                    : t('Check grant', '核对补发')}
              </Button>
            </DialogFooter>
          </>,
          () => {
            if (!phase.checking) back()
          },
        )}
      {phase.kind === 'changed' &&
        panel(
          t('Review the balance', '重新核对余额'),
          <>
            <p role="alert">
              {t(
                'Grant not confirmed. Refresh the account and check the balance before trying again.',
                '未确认补发结果，请更新账号并核对余额后再操作。',
              )}
            </p>
            <Button data-cancel variant="outline" onClick={close}>
              {t('Refresh account', '更新账号')}
            </Button>
          </>,
        )}
      {saved &&
        (saved.repeated ? (
          panel(
            t('Another grant recorded', '已记录再次补发'),
            <>
              <div className="rounded-lg bg-muted p-3" title={saved.receipt.auditId}>
                {saved.receipt.auditId.slice(0, 8)} · {saved.receipt.before} {t('to', '至')}{' '}
                {scans(saved.receipt.after)} · {operator} · {id.slice(0, 8)}
              </div>
              <p>{saved.receipt.reason}</p>
              <DialogFooter>
                <Button data-cancel variant="outline" onClick={close}>
                  {t('Close', '关闭')}
                </Button>
              </DialogFooter>
            </>,
          )
        ) : (
          <div
            className="fixed top-20 right-4 flex max-w-[min(30rem,90vw)] items-center gap-4 rounded-lg border bg-popover p-4 shadow-lg"
            role="status"
          >
            <div>
              <b>
                {t(
                  scans(saved.receipt.quantity) + ' granted to ' + p.nickname,
                  '已向' + p.nickname + '补发 ' + scans(saved.receipt.quantity),
                )}{' '}
                · {id.slice(0, 8)}
              </b>
              <br />
              {b.remaining}
              {t(' available · Grant expires ', ' 次可用 · 补发失效时间 ')}
              {stamp(saved.receipt.resetAt, true)} UTC
            </div>
            <Button
              variant="ghost"
              size="icon"
              autoFocus
              aria-label={t('Close', '关闭')}
              onClick={close}
            >
              <X />
            </Button>
          </div>
        ))}
    </div>
  )
}
