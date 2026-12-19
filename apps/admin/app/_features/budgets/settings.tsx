import { useEffect, useRef, useState } from 'react'
import action from '@darwindex/ui/action.module.css'
import ui from '../../_ui/workspace.module.css'
import css from './budgets.module.css'
import { api } from '../auth'
import { money, type Change, type Summary, type Translate, type Kind } from './model'

const primary = 'primary ' + action.primary
const path = '/v1/admin/budgets'
function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={css.dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}

export function Settings({
  active,
  summary,
  t,
  back,
  update,
  recheck,
  busy,
  setBusy,
}: {
  active: boolean
  summary: Summary
  t: Translate
  back: () => void
  update: (s: Summary) => void
  recheck: () => void
  busy: boolean
  setBusy: (v: boolean) => void
}) {
  const [kind, setKind] = useState<Kind>('scan')
  const [modal, setModal] = useState<'confirm' | 'failed' | 'saved' | 'conflict' | 'unknown'>()
  const [request, setRequest] = useState<Change>()
  const [invalid, setInvalid] = useState(false)
  const [rejected, setRejected] = useState(false)
  const current = summary[kind]
  function start(k: Kind) {
    const b = summary[k]
    return {
      amount: (b.limitMicros / 1e6).toFixed(2),
      levels: b.thresholds.join(', '),
      email: b.email ?? '',
    }
  }
  const [scanDraft, setScanDraft] = useState(() => start('scan'))
  const [catalogDraft, setCatalogDraft] = useState(() => start('catalog'))
  const [draft, setDraft] =
    kind === 'scan' ? ([scanDraft, setScanDraft] as const) : ([catalogDraft, setCatalogDraft] as const)
  if (!active) return null
  const parts = draft.levels.split(/[,，]/).map((v) => v.trim())
  const thresholds = parts.map(Number)
  const limitMicros = Math.round(Number(draft.amount) * 100) * 10000
  const validAmount = /^\d+(\.\d{1,2})?$/.test(draft.amount) && Number.isSafeInteger(limitMicros)
  const validLevels = thresholds.every(
    (v, i) => /^\d+$/.test(parts[i]!) && v >= 1 && v <= 100 && (!i || v > thresholds[i - 1]!),
  )
  const email = draft.email.trim().toLowerCase()
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254
  const name =
    kind === 'scan'
      ? t('Player scan budget', '玩家扫描预算')
      : t('Catalog production budget', '物种制作预算')
  const thresholdLabel = t('Warning thresholds · %', '预警阈值 · %')
  const emailLabel = t('Notify by email', '通知邮箱')
  const differences = [
    [name, money(current.limitMicros), money(limitMicros)],
    [thresholdLabel, current.thresholds.join(', '), thresholds.join(', ')],
    [emailLabel, current.email ?? '', email],
  ].filter(([, a, b]) => a !== b)
  function select(k: Kind) {
    if (kind === 'catalog') setCatalogDraft(start('catalog'))
    if (modal === 'saved' && kind === 'scan') setScanDraft(start('scan'))
    setKind(k)
    setInvalid(false)
    setRejected(false)
    setModal(undefined)
    setRequest(undefined)
  }
  function confirm() {
    if (!validAmount || !validLevels || !validEmail) {
      setInvalid(true)
      return
    }
    setRequest({
      kind,
      limitMicros,
      thresholds,
      email,
      revision: current.revision,
      requestId: crypto.randomUUID(),
    })
    setModal('confirm')
  }
  function saved(s: Summary) {
    update({ ...summary, [kind]: s[kind] })
    setModal(s.receipt && s.receipt.revision !== s[kind].revision ? 'conflict' : 'saved')
  }
  async function check(definiteFailure = false) {
    setBusy(true)
    try {
      const { data, response } = await api.GET(path, {
        params: { query: { requestId: request?.requestId } },
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401 || response.status === 403) return recheck()
      if (!data) {
        setModal('unknown')
        return
      }
      if (data.receipt?.change.requestId === request?.requestId && data.receipt) return saved(data)
      if (data[kind].revision === current.revision) setModal(definiteFailure ? 'failed' : 'unknown')
      else {
        update({ ...summary, [kind]: data[kind] })
        setModal('conflict')
      }
    } catch {
      setModal('unknown')
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (!request || busy) return
    setBusy(true)
    try {
      const { data, response } = await api.POST(path, {
        body: request,
        signal: AbortSignal.timeout(10000),
      })
      if (data) return saved(data)
      if (response.status === 401 || response.status === 403) return recheck()
      if (response.status === 400) {
        setRejected(true)
        setModal(undefined)
        return
      }
      await check(response.status === 503 || response.status === 409)
    } catch {
      await check()
    } finally {
      setBusy(false)
    }
  }
  const cancel = t('Cancel', '取消')
  const saveLabel = t('Save changes', '保存更改')
  const effect = t(
    'Effective immediately for new tasks. Existing reservations and spend stay on the ledger.',
    '对新任务立即生效，保留已有预留和实耗。',
  )
  const title =
    modal === 'saved'
      ? t('Settings saved', '设置已保存')
      : modal === 'confirm'
        ? t('Save these settings?', '确认保存设置？')
        : modal === 'unknown'
          ? t('Check save status', '核对保存状态')
          : t('Settings not saved', '设置未保存')
  const dismiss = () => {
    if (!busy) {
      if (modal === 'saved') select('scan')
      else setModal(undefined)
    }
  }
  const fields = (
    <>
      <div className={css.fields}>
        <label>
          {t('Daily limit · USD', '日限额 · USD')}
          <input
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
          />
          {invalid && !validAmount && (
            <span role="alert">
              {t(
                'Enter a non-negative amount with up to two decimals.',
                '请用不小于 0 的数，最多两位小数。',
              )}
            </span>
          )}
        </label>
        <label>
          {thresholdLabel}
          <input value={draft.levels} onChange={(e) => setDraft({ ...draft, levels: e.target.value })} />
          {invalid && !validLevels && (
            <span role="alert">
              {t(
                'Enter increasing whole percentages from 1 to 100, separated by commas.',
                '请从小到大输入 1 到 100 的整数，用 , 分开。',
              )}
            </span>
          )}
        </label>
      </div>
      <label>
        {emailLabel}
        <input
          type="email"
          value={draft.email}
          onChange={(e) => {
            setRejected(false)
            setDraft({ ...draft, email: e.target.value })
          }}
        />
        {((invalid && !validEmail) || rejected) && (
          <span role="alert">{t('Enter a valid email.', '请输入有效邮箱。')}</span>
        )}
      </label>
      <small>{effect}</small>
    </>
  )
  const buttons = (
    <>
      <button className={css.auxiliary} onClick={() => (kind === 'catalog' ? select('scan') : back())}>
        {cancel}
      </button>
      <button
        className={primary}
        disabled={(!differences.length && validAmount && validLevels) || busy}
        onClick={confirm}
      >
        {kind === 'catalog' ? t('Save budget', '保存预算') : saveLabel}
      </button>
    </>
  )
  return (
    <>
      <div className="row">
        <div>
          <h1>{t('Settings', '设置')}</h1>
          <p>
            {t(
              'Review when each change takes effect before saving.',
              '保存前请核对各项变更的生效时间。',
            )}
          </p>
        </div>
        <div className={css.actions}>
          <button className={css.auxiliary} disabled={busy} onClick={() => select('catalog')}>
            {t('Catalog budget', '制作预算')}
          </button>
          {kind === 'scan' && buttons}
        </div>
      </div>
      <div className={ui.columns}>
        {kind === 'scan' ? (
          <section>
            <h2>{name}</h2>
            {fields}
          </section>
        ) : (
          !modal && (
            <Modal title={name} close={() => select('scan')}>
              <p>
                {t(
                  'Species drafts and separate artwork. Independent from player scans.',
                  '物种资料与单独绘图，和玩家扫描分开核算。',
                )}
              </p>
              {fields}
              <div className={css.actions}>{buttons}</div>
            </Modal>
          )
        )}
        <section>
          <h2>{t('Daily budgets · UTC', '日预算 · UTC')}</h2>
          <div className={ui.lines}>
            <div>
              {t('Player scans', '玩家扫描')}
              <b>{money(summary.scan.limitMicros)}</b>
            </div>
            <div>
              {t('Catalog production', '物种制作')}
              <b>{money(summary.catalog.limitMicros)}</b>
            </div>
          </div>
          <small>
            {t(
              'Resets at 00:00 UTC. Each threshold applies once per budget per day.',
              'UTC 00:00 重置，每项预算的每个阈值每天最多提醒一次。',
            )}
          </small>
        </section>
      </div>
      {modal && (
        <Modal key={modal} title={title} close={dismiss}>
          {modal === 'saved' ? (
            <>
              <p role="status">
                {name} · {effect}
              </p>
              <div className={css.actions}>
                <button className={ui.secondary} onClick={dismiss}>
                  {t('Close', '关闭')}
                </button>
              </div>
            </>
          ) : (
            <>
              {!differences.some(([field]) => field === name) && <b>{name}</b>}
              {modal !== 'confirm' && (
                <div role="alert" className={css.error}>
                  {modal === 'conflict'
                    ? t(
                        'Another administrator changed the budget. Review the latest values before saving.',
                        '预算已由其他管理员修改，请核对最新值后再保存。',
                      )
                    : modal === 'unknown'
                      ? t('Save status unknown. Check before retrying.', '保存结果未知，请先核对。')
                      : t(
                          'Your edits are still here. The previous settings remain active.',
                          '已保留输入，原配置继续生效。',
                        )}
                </div>
              )}
              <div className={ui.lines}>
                {differences.map(([field, a, b]) => (
                  <div key={field}>
                    {field}
                    <b>
                      {a || '—'} {t('to', '改为')} {b}
                    </b>
                  </div>
                ))}
              </div>
              <small>{effect}</small>
              <div className={css.actions}>
                <button
                  disabled={busy}
                  className={modal === 'conflict' ? ui.secondary : css.auxiliary}
                  onClick={dismiss}
                >
                  {modal === 'confirm' ? cancel : t('Back to edits', '返回编辑')}
                </button>
                {modal === 'unknown' && (
                  <button className={css.auxiliary} disabled={busy} onClick={() => setModal('confirm')}>
                    {t('Try again', '重试')}
                  </button>
                )}
                {modal !== 'conflict' && (
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={
                      modal === 'unknown'
                        ? () => check()
                        : modal === 'failed'
                          ? () => setModal('confirm')
                          : save
                    }
                  >
                    {busy
                      ? t('Please wait…', '请稍候…')
                      : modal === 'unknown'
                        ? t('Check status', '核对状态')
                        : modal === 'failed'
                          ? t('Try again', '重试')
                          : saveLabel}
                  </button>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
