import { ActionBar } from '../../_ui/action-bar'
import { utcStamp } from '../../_lib/stamp'
import { ScanLine, PawPrint } from 'lucide-react'
import { Input } from '../../_ui/base/input'
import { Button } from '../../_ui/base/button'
import { PageTitle } from '../../_ui/page-title'
import { Hint, useGameSettings } from './game-settings'
import { Modal } from '../../_ui/modal'
import { Fragment, useRef, useState } from 'react'
import ui from '../../_ui/workspace.module.css'
import css from './budgets.module.css'
import { api } from '../auth'
import { money, type Change, type Summary, type Translate, type Kind } from './model'

const path = '/v1/admin/settings'
export function Settings({
  active,
  summary,
  t,
  update,
  recheck,
  busy,
  setBusy,
}: {
  active: boolean
  summary: Summary
  t: Translate
  update: (s: Summary) => void
  recheck: () => void
  busy: boolean
  setBusy: (v: boolean) => void
}) {
  const [saved, setSaved] = useState<{ kind: Kind; receipt: Summary['receipt'] }[]>([])
  const [kind, setKind] = useState<Kind>('scan')
  const [modal, setModal] = useState<'confirm' | 'failed' | 'saved' | 'conflict' | 'unknown'>()
  const [requests, setRequests] = useState<Change[]>([])
  const form = useRef<HTMLDivElement>(null)
  const [invalid, setInvalid] = useState(false)
  const [rejected, setRejected] = useState(false)
  function start(k: Kind, source = summary) {
    const b = source[k]
    return {
      amount: (b.limitMicros / 1e6).toFixed(2),
      levels: b.thresholds.join(', '),
      email: b.email ?? '',
    }
  }
  const [scanDraft, setScanDraft] = useState(() => start('scan'))
  const [catalogDraft, setCatalogDraft] = useState(() => start('catalog'))
  const game = useGameSettings(summary.settings, t, invalid)
  if (!active) return null
  const thresholdLabel = t('Warning thresholds · %', '预警阈值 · %')
  const emailLabel = t('Notify by email', '通知邮箱')
  const effect = t(
    'Effective immediately. Existing reservations and spend stay on record.',
    '对新任务立即生效，保留已有预留和实耗。',
  )
  function budget(kind: Kind) {
    const current = summary[kind]
    const draft = kind === 'scan' ? scanDraft : catalogDraft
    const parts = draft.levels.split(/[,，]/).map((v) => v.trim())
    const thresholds = parts.map(Number)
    const limitMicros = Math.round(Number(draft.amount) * 100) * 10000
    const validAmount = /^\d+(\.\d{1,2})?$/.test(draft.amount) && Number.isSafeInteger(limitMicros)
    const validLevels = thresholds.every(
      (v, i) => /^\d+$/.test(parts[i]!) && v >= 1 && v <= 100 && (!i || v > thresholds[i - 1]!),
    )
    const email = draft.email.trim().toLowerCase()
    const untouchedEmail =
      kind === 'scan' &&
      !email &&
      !current.email &&
      limitMicros === current.limitMicros &&
      thresholds.join() === current.thresholds.join()
    const validEmail =
      untouchedEmail || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254)
    const name =
      kind === 'scan'
        ? t('Player scan budget', '玩家扫描预算')
        : t('Catalog production budget', '物种制作预算')
    const differences = [
      [name, money(current.limitMicros), money(limitMicros), effect],
      [thresholdLabel, current.thresholds.join(', '), thresholds.join(', '), effect],
      [emailLabel, current.email ?? '', email, effect],
      ...(kind === 'scan' ? game.differences : []),
    ].filter(([, a, b]) => a !== b)
    const valid = validAmount && validLevels && validEmail && (kind === 'catalog' || game.valid)
    const unchanged =
      !differences.length && validAmount && validLevels && (kind === 'catalog' || game.valid)
    return {
      kind,
      name,
      draft,
      validAmount,
      validLevels,
      validEmail,
      differences,
      valid,
      unchanged,
      limitMicros,
      thresholds,
      email,
    }
  }
  const scan = budget('scan')
  const catalog = budget('catalog')
  const changes = [scan, catalog].filter((target) => !target.unchanged)
  const differences = changes.flatMap((target) =>
    target.differences.map(([field, ...rest]) => [
      field === thresholdLabel || field === emailLabel ? target.name + ' · ' + field : field,
      ...rest,
    ]),
  )
  function confirm() {
    setInvalid(true)
    setRejected(false)
    setSaved([])
    if (changes.some((target) => !target.valid)) {
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLInputElement>('label:has([role="alert"]) input')?.focus(),
      )
      return
    }
    setInvalid(false)
    setRequests(
      changes.map(({ kind, limitMicros, thresholds, email }) => ({
        kind,
        limitMicros,
        thresholds,
        email: email || null,
        settings: kind === 'scan' ? game.settings : undefined,
        revision: summary[kind].revision,
        requestId: crypto.randomUUID(),
      })),
    )
    setModal('confirm')
  }

  // Each budget has its own revision and idempotency key. Only retry unfinished changes.
  async function save(checkOnly = false) {
    if (busy) return
    setBusy(true)
    let latest = summary
    try {
      for (const request of requests) {
        const { kind, requestId } = request
        setKind(kind)
        let result: Summary | undefined
        let definiteFailure = false
        if (!checkOnly) {
          try {
            const { data, response } = await api.PATCH(path, {
              body: request,
              signal: AbortSignal.timeout(10000),
            })
            if ([401, 403].includes(response.status)) return recheck()
            if (response.status === 400) {
              setRejected(true)
              setModal(undefined)
              return
            }
            result = data
            definiteFailure = response.status === 503 || response.status === 409
          } catch {
            // Resolve an interrupted write using its original request ID.
          }
        }
        checkOnly = false
        if (!result) {
          const { data, response } = await api.GET(path, {
            params: { query: { requestId } },
            signal: AbortSignal.timeout(10000),
          })
          if ([401, 403].includes(response.status)) return recheck()
          if (!data) return setModal('unknown')
          if (data.receipt?.change.requestId !== requestId) {
            if (data[kind].revision === request.revision)
              return setModal(definiteFailure ? 'failed' : 'unknown')
            update({
              ...latest,
              [kind]: data[kind],
              settings: kind === 'scan' ? data.settings : latest.settings,
            })
            return setModal('conflict')
          }
          result = data
        }
        latest = {
          ...latest,
          asOf: result.asOf,
          [kind]: result[kind],
          settings: kind === 'scan' ? result.settings : latest.settings,
        }
        update(latest)
        if (kind === 'scan') {
          setScanDraft(start(kind, latest))
          game.reset(latest.settings)
        } else setCatalogDraft(start(kind, latest))
        const receipt = result.receipt
        setSaved((previous) => [...previous, { kind, receipt }])
        setRequests((previous) => previous.slice(1))
      }
      setModal('saved')
    } catch {
      setModal('unknown')
    } finally {
      setBusy(false)
    }
  }
  const cancel = t('Cancel', '取消')
  const saveLabel = t('Save changes', '保存更改')
  const title =
    modal === 'saved'
      ? t('Settings saved', '设置已保存')
      : modal === 'confirm'
        ? t('Save these settings?', '确认保存设置？')
        : modal === 'unknown'
          ? t('Check save status', '核对保存状态')
          : saved.length
            ? t('Some settings saved', '部分设置已保存')
            : t('Settings not saved', '设置未保存')
  const dismiss = () => {
    if (busy) return
    if (modal === 'saved') setSaved([])
    setModal(undefined)
  }
  const partial =
    saved.some((item) => item.kind === 'scan') && modal !== 'saved' && !busy && !catalog.unchanged
  const partialNotice = partial && (
    <p role="status">
      {t('Player settings saved. Catalog budget pending.', '玩家设置已保存，制作预算尚未确认保存。')}
    </p>
  )
  function fields(target: ReturnType<typeof budget>) {
    const { name, draft, validAmount, validLevels, validEmail } = target
    const setDraft = target.kind === 'scan' ? setScanDraft : setCatalogDraft
    const showErrors = invalid && !target.unchanged
    return (
      <section aria-label={name}>
        <div className={css.heading}>
          <h2>
            {target.kind === 'scan' ? <ScanLine size={19} /> : <PawPrint size={19} />}
            {name}
          </h2>
          <Hint
            text={
              target.kind === 'scan'
                ? t(
                    'Player scans only. Independent from catalog production.',
                    '仅用于玩家扫描，和物种制作分开核算。',
                  )
                : t(
                    'Species drafts and separate artwork. Independent from player scans.',
                    '物种资料与单独绘图，和玩家扫描分开核算。',
                  )
            }
          />
        </div>
        <small>{effect}</small>
        <div className={css.fields}>
          <label>
            {t('Daily limit · USD', '日限额 · USD')}
            <Input
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
            />
            {showErrors && !validAmount && (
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
            <Input
              value={draft.levels}
              onChange={(e) => setDraft({ ...draft, levels: e.target.value })}
            />
            {showErrors && !validLevels && (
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
          <Input
            type="email"
            value={draft.email}
            onChange={(e) => {
              if (kind === target.kind) setRejected(false)
              setDraft({ ...draft, email: e.target.value })
            }}
          />
          {((showErrors && !validEmail) || (rejected && kind === target.kind)) && (
            <span role="alert">{t('Enter a valid email.', '请输入有效邮箱。')}</span>
          )}
        </label>
      </section>
    )
  }
  return (
    <>
      <PageTitle title={t('Settings', '设置')} />
      {!modal && partialNotice}
      <div ref={form} className={css.game}>
        {game.access}
        {game.rewards}
        {fields(scan)}
        {fields(catalog)}
      </div>
      <ActionBar>
        <small className="mr-auto">
          {changes.length ? t('Unsaved changes', '有未保存的更改') : utcStamp(summary.asOf) + ' UTC'}
        </small>
        <Button
          variant="outline"
          disabled={busy || !changes.length}
          onClick={() => {
            game.reset(summary.settings)
            setScanDraft(start('scan'))
            setCatalogDraft(start('catalog'))
            setInvalid(false)
            setRejected(false)
            setSaved([])
          }}
        >
          {t('Discard changes', '放弃更改')}
        </Button>
        <Button disabled={busy || !changes.length} onClick={confirm}>
          {saveLabel}
        </Button>
      </ActionBar>
      {modal && (
        <Modal className={css.dialog} key={modal} title={title} close={dismiss}>
          {modal === 'saved' ? (
            <>
              {saved.map(({ kind, receipt }) => (
                <Fragment key={kind}>
                  {receipt && receipt.revision !== summary[kind].revision && (
                    <p role="status">
                      {t(
                        'Saved, then updated again. Close to review the latest values.',
                        '本次已保存，当前设置已有变更。关闭后可查看最新设置。',
                      )}
                    </p>
                  )}
                  {receipt?.effective.includes('budget_immediate') && (
                    <p role="status">
                      {kind === 'scan' ? scan.name : catalog.name} · {effect}
                    </p>
                  )}
                  <div className={ui.lines}>
                    {receipt?.effective.map((item) => {
                      if (item === 'budget_immediate') return null
                      const [field, when] = game.effects[item]
                      return (
                        <div key={item}>
                          {field}
                          <b>{when}</b>
                        </div>
                      )
                    })}
                  </div>
                </Fragment>
              ))}
              <small>{t('Recorded in Activity Logs', '已记入操作日志')}</small>
              <div className={css.actions}>
                <Button variant="outline" onClick={dismiss}>
                  {t('Close', '关闭')}
                </Button>
              </div>
            </>
          ) : (
            <>
              {partialNotice}
              {modal !== 'confirm' && (
                <div role="alert" className={css.error}>
                  {modal === 'conflict'
                    ? t(
                        'Another administrator changed the settings. Review the latest values before saving.',
                        '设置已由其他管理员修改，请核对最新值后再保存。',
                      )
                    : modal === 'unknown'
                      ? t('Save status unknown. Check before retrying.', '保存结果未知，请先核对。')
                      : t(
                          'Your edits are still here. The previous settings remain active.',
                          '已保留输入，原配置继续生效。',
                        )}
                </div>
              )}
              <div className={ui.lines + ' ' + css.differences}>
                {differences.map(([field, a, b, when]) => (
                  <Fragment key={field}>
                    {modal === 'failed' ? (
                      <>
                        <div>
                          {field}
                          <b>
                            {a || '—'} {t('remains active', '仍生效')}
                          </b>
                        </div>
                        <div>
                          {t('Draft', '草稿')}
                          <b>{b}</b>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          {field}
                          <b>
                            {a || '—'} {t('to', '改为')} {b}
                          </b>
                        </div>
                        <small>{when}</small>
                      </>
                    )}
                  </Fragment>
                ))}
              </div>
              <div className={css.actions}>
                <Button
                  disabled={busy}
                  data-cancel
                  variant={modal === 'conflict' ? 'outline' : 'ghost'}
                  onClick={dismiss}
                >
                  {modal === 'confirm' ? cancel : t('Back to edits', '返回编辑')}
                </Button>
                {modal === 'unknown' && (
                  <Button variant="ghost" disabled={busy} onClick={() => setModal('confirm')}>
                    {t('Try again', '重试')}
                  </Button>
                )}
                {modal !== 'conflict' && (
                  <Button
                    disabled={busy}
                    onClick={
                      modal === 'unknown'
                        ? () => save(true)
                        : modal === 'failed'
                          ? () => setModal('confirm')
                          : () => save()
                    }
                  >
                    {busy
                      ? t('Please wait…', '请稍候…')
                      : modal === 'unknown'
                        ? t('Check status', '核对状态')
                        : modal === 'failed'
                          ? t('Try again', '重试')
                          : saveLabel}
                  </Button>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
