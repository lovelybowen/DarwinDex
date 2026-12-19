import { useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import action from '@darwindex/ui/action.module.css'
import { api } from '../auth'
import { Modal } from '../../_ui/modal'
import { stamp } from '../../_lib/stamp'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'

type Player = components['schemas']['AdminPlayer']
type Command = components['schemas']['ScanGrant']
type Result = components['schemas']['GrantResult']
type Phase =
  | { kind: 'closed' | 'edit' | 'busy' | 'changed' | 'invalid' }
  | { kind: 'unknown'; requestId: string; command?: Command; checking?: boolean; retry?: boolean }
  | { kind: 'saved'; receipt: Result['receipt']; repeated: boolean }

const path = '/v1/admin/players/{id}/grants'
const primary = 'primary ' + action.primary

function grantMarker(playerId: string, value?: string | null) {
  const key = 'scan-grant.' + playerId
  try {
    if (value === undefined) return sessionStorage.getItem(key)
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    return null
  }
}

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
  const [phase, set] = useState<Phase>(() => {
    const requestId = grantMarker(id)
    return requestId ? { kind: 'unknown', requestId } : { kind: 'closed' }
  })
  const [count, change] = useState('2')
  const [reason, write] = useState('')
  const [invalid, warn] = useState(false)
  const quantity = Number(count)
  const valid = /^[1-9]\d*$/.test(count) && quantity <= 2147483647 - b.remaining
  const repeat = p.grants > 0
  const expiry = stamp(b.resetAt, true) + ' UTC'
  const busy = phase.kind === 'busy'
  function close() {
    if (busy) return
    if (phase.kind === 'changed') reload()
    if (phase.kind === 'saved') trigger.current?.focus()
    set({ kind: 'closed' })
  }
  async function submit(requestId: string, command?: Command) {
    const original = phase.kind === 'unknown' ? phase.command : command
    set(phase.kind === 'unknown' ? { ...phase, checking: true } : { kind: 'busy' })
    const params = { path: { id } }
    const signal = AbortSignal.timeout(10000)
    grantMarker(id, requestId)
    try {
      const reply = command
        ? await api.POST(path, { params, body: command, signal })
        : await api.GET(path, { params: { ...params, query: { requestId } }, signal })
      if ([401, 403].includes(reply.response.status)) return recheck()
      if (!reply.data && ![400, 404, 409].includes(reply.response.status)) throw new Error()
      if (!command && original && reply.response.status === 404)
        return set({ kind: 'unknown', requestId, command: original, retry: true })
      grantMarker(id, null)
      if (command && reply.response.status === 400) return set({ kind: 'invalid' })
      if (!reply.data) return set({ kind: 'changed' })
      updated(reply.data)
      set({ kind: 'saved', receipt: reply.data.receipt, repeated: repeat && !!original })
    } catch {
      set({ kind: 'unknown', requestId, command: original })
    }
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
    <input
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
    'aria-invalid': invalid && !reason.trim(),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (phase.kind === 'invalid') set({ kind: 'edit' })
      write(e.target.value)
    },
  }
  const cancel = (
    <button data-cancel className={repeat ? ui.secondary : undefined} disabled={busy} onClick={close}>
      {t('Cancel', '取消')}
    </button>
  )
  return (
    <div className={css.source + ' ' + css.grant}>
      <button
        ref={trigger}
        className={primary}
        onClick={() => {
          write('')
          change('2')
          warn(false)
          set({ kind: 'edit' })
        }}
      >
        {t('Grant scans', '补发次数')}
      </button>
      {(phase.kind === 'edit' || phase.kind === 'invalid' || busy) && (
        <Modal
          title={
            repeat
              ? t('Grant again to ' + p.nickname + '?', '再次补发给' + p.nickname + '？')
              : t('Grant scans for today', '补发今日次数')
          }
          close={close}
        >
          {!repeat && person}
          {repeat ? (
            <div className={ui.lines}>
              <div>
                {t('Available now', '当前余额')}
                <b>{scans(b.remaining)}</b>
              </div>
              <div>
                {t('Additional scans', '补发次数')}
                {amount}
              </div>
              <div>
                {t('New balance', '补发后余额')}
                <b>{valid ? scans(b.remaining + quantity) : '-'}</b>
              </div>
            </div>
          ) : (
            <div className={css.amount}>
              <label>
                {t('Extra scans', '补发次数')}
                {amount}
              </label>
              <label>
                {t('New balance', '补发后余额')}
                <input readOnly value={valid ? scans(b.remaining + quantity) : '-'} />
              </label>
            </div>
          )}
          {!valid && (
            <span role="alert">
              {t(
                'Enter a positive whole number within the balance limit.',
                '请确认补发次数，需大于 0。',
              )}
            </span>
          )}
          <label>
            {t('Reason · required', '补发说明 *')}
            {repeat ? (
              <input {...why} placeholder={t('Why is another grant needed?', '请输入再次补发的说明')} />
            ) : (
              <textarea {...why} rows={3} />
            )}
            {phase.kind === 'invalid' && (
              <span role="alert">
                {t(
                  'Remove links, coordinates and login details from the reason.',
                  '补发说明中请勿包含链接、坐标或登录信息。',
                )}
              </span>
            )}
            {invalid && !reason.trim() && (
              <span role="alert">{t('Enter a reason for this grant.', '请输入本次补发说明。')}</span>
            )}
          </label>
          {repeat ? (
            <small>
              {operator} · {p.email} · {id.slice(0, 8)} · {t('Expires ', '失效时间 ')}
              {expiry}
            </small>
          ) : (
            <div className="note">
              {operator} · {t('Available now ', '当前余额 ')}
              {scans(b.remaining)} · {t('Expires ', '失效时间 ')}
              {expiry}
              <br />
              {t('The daily limit and platform budget stay the same.', '每日额度和平台预算保持不变。')}
            </div>
          )}
          <div className={css.grantActions}>
            {cancel}
            <button
              className={primary}
              disabled={busy || !valid || (invalid && !reason.trim())}
              onClick={confirm}
            >
              {busy
                ? t('Checking…', '正在核对…')
                : t(
                    'Grant ' + (valid ? scans(quantity) : 'scans'),
                    '补发' + (valid ? scans(quantity) : '次数'),
                  )}
            </button>
          </div>
        </Modal>
      )}
      {phase.kind === 'unknown' && (
        <Modal
          title={t('Check the original grant', '核对原补发结果')}
          close={() => {
            if (!phase.checking) back()
          }}
        >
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
          <div className={css.grantActions}>
            <button data-cancel disabled={phase.checking} onClick={back}>
              {t('Back to users', '返回用户页')}
            </button>
            <button
              disabled={phase.checking}
              className={primary}
              onClick={() => void submit(phase.requestId, phase.retry ? phase.command : undefined)}
            >
              {phase.checking
                ? t('Checking…', '正在核对…')
                : phase.retry
                  ? t('Retry original grant', '重试原补发')
                  : t('Check grant', '核对补发')}
            </button>
          </div>
        </Modal>
      )}
      {phase.kind === 'changed' && (
        <Modal title={t('Review the balance', '重新核对余额')} close={close}>
          <p role="alert">
            {t(
              'Grant not confirmed. Refresh the account and check the balance before trying again.',
              '未确认补发结果，请更新账号并核对余额后再操作。',
            )}
          </p>
          <button className={ui.secondary} data-cancel onClick={close}>
            {t('Refresh account', '更新账号')}
          </button>
        </Modal>
      )}
      {saved &&
        (saved.repeated ? (
          <Modal title={t('Another grant recorded', '已记录再次补发')} close={close}>
            <div className={'note ' + css.settled} title={saved.receipt.auditId}>
              {saved.receipt.auditId.slice(0, 8)} · {saved.receipt.before} {t('to', '至')}{' '}
              {scans(saved.receipt.after)} · {operator} · {id.slice(0, 8)}
            </div>
            <p>{saved.receipt.reason}</p>
            <div className={css.grantActions}>
              <button className={ui.secondary} data-cancel onClick={close}>
                {t('Close', '关闭')}
              </button>
            </div>
          </Modal>
        ) : (
          <div className={css.toast} role="status">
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
            <button autoFocus aria-label={t('Close', '关闭')} onClick={close}>
              <svg width="18" height="18" viewBox="0 0 12 12" aria-hidden>
                <path
                  fill="currentColor"
                  d="M1 1h2v2H1zM3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM9 1h2v2H9zM7 3h2v2H7zM3 7h2v2H3zM1 9h2v2H1z"
                />
              </svg>
            </button>
          </div>
        ))}
    </div>
  )
}
