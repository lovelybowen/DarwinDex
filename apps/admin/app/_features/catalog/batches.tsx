import { ActionBar } from '../../_ui/action-bar'
import { useLeaveGuard } from '../../_lib/leave-guard'
import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { Modal, primary, type Editing } from './editing'
import { startForm, type Form, type Translate, type Species } from './identity'
import { Match } from './checks'
import { BatchDialog, type Notice } from './batch-dialog'
import { SourceForm } from './source'
import { BatchList, BatchRows } from './batch-progress'
import css from './catalog.module.css'
import s from './batches.module.css'
import ui from './species.module.css'

type Schemas = components['schemas']
type Batch = Schemas['Batch']
type Row = Schemas['BatchRow']

export function Batches({
  t,
  id,
  navigate,
  edit,
  view,
  recheck,
  editing,
}: {
  t: Translate
  id?: string
  navigate: (id?: string) => void
  edit: (record: Species, id: string) => void
  view: (record: Species, id: string) => void
  recheck: () => void
  editing: Editing
}) {
  const [creating, setCreating] = useState(false)
  const [text, setText] = useState('')
  const [list, setList] = useState<Schemas['BatchHistory']>()
  const [batch, setBatch] = useState<Batch>()
  const [source, setSource] = useState<{ row: Row; form?: Form }>()
  const [notice, setNotice] = useState<Notice>()
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<number>()
  const [submission, setSubmission] = useState<{ requestId: string; creating: boolean }>()
  const [refresh, setRefresh] = useState(0)
  const busy = waiting || editing.busy
  const names = text
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean)
  const invalid = names.length > 100 || names.some((name) => name.length > 160)
  const dirty =
    (creating && !!text.trim() && !submission) ||
    !!(source?.form && JSON.stringify(source.form) !== JSON.stringify(startForm(source.row.name)))
  const canDiscard = useLeaveGuard(dirty, t)
  function created(result: Batch) {
    setText('')
    setCreating(false)
    setBatch(undefined)
    setList(
      (previous) =>
        previous && {
          ...previous,
          batches: [result, ...previous.batches.filter((item) => item.id !== result.id)],
        },
    )
    navigate()
  }
  function fail(status: number) {
    if (status === 401 || status === 403) recheck()
    else setError(status)
  }
  function check() {
    setError(undefined)
    setRefresh((value) => value + 1)
  }
  useEffect(() => {
    if (error !== undefined || waiting || source) return
    const controller = new AbortController()
    const signal = controller.signal
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const timeout = AbortSignal.any([signal, AbortSignal.timeout(15000)])
        const result = await api.GET('/v1/admin/batches', { signal: timeout })
        if (signal.aborted) return
        if (!result.data) return fail(result.response.status)
        setList(result.data)
        const target = submission?.requestId ?? id
        if (!target) {
          if (result.data.batches.some((b) => b.running)) timer = setTimeout(load, 2500)
          return
        }
        const data = submission
          ? await api.GET('/v1/admin/operations/{id}', {
              params: { path: { id: target } },
              headers: { Accept: 'application/vnd.darwindex.batch+json' },
              signal: timeout,
            })
          : await api.GET('/v1/admin/batches/{id}', {
              params: { path: { id: target } },
              signal: timeout,
            })
        if (signal.aborted) return
        if (!data.data) {
          if (data.response.status === 404 && submission) {
            setSubmission(undefined)
            setBatch(undefined)
          }
          return fail(data.response.status)
        }
        if (!('rows' in data.data)) return fail(409)
        if (submission) {
          setSubmission(undefined)
          if (submission.creating) return created(data.data)
        }
        setBatch(data.data)
        if (data.data.running) timer = setTimeout(load, 2000)
      } catch {
        if (!signal.aborted) fail(503)
      }
    }
    void load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [id, submission, refresh, error, waiting, source])
  async function submit(action?: Schemas['BatchAction']) {
    if (busy || error !== undefined || submission) return
    setWaiting(true)
    setNotice(undefined)
    const signal = AbortSignal.timeout(15000)
    try {
      const body = { requestId: crypto.randomUUID(), names }
      setSubmission({ requestId: action?.requestId ?? body.requestId, creating: !action })
      const result = action
        ? await api.POST('/v1/admin/batches/{id}/retry', {
            params: { path: { id: batch!.id } },
            body: action,
            signal,
          })
        : await api.POST('/v1/admin/batches', { body, signal })
      if (!result.data) {
        if (result.response.status < 500) setSubmission(undefined)
        return fail(result.response.status)
      }
      setSubmission(undefined)
      if (!action) return created(result.data)
      setBatch(result.data)
      if ('module' in action && result.data.rows[action.line - 1]?.state !== 'budget') {
        setNotice({ kind: 'retried', module: action.module })
      }
      setSource(undefined)
      navigate(result.data.id)
    } catch {
      fail(503)
    } finally {
      setWaiting(false)
    }
  }
  const feedback = (
    <>
      {editing.message}
      {error !== undefined && (
        <div className={s.error} role="alert">
          {error === 400
            ? t('Check the names and source fields.', '请核对学名和出处。')
            : error === 409
              ? t('This task changed. Check its result.', '任务已更新，请核对结果。')
              : error === 404
                ? t(
                    'Batch not found. Check the batch list before submitting.',
                    '未找到批次，请先核对批次列表。',
                  )
                : t('Unable to confirm. Check the original request.', '结果不明，请先核对原请求。')}
          <button
            type="button"
            className={css.secondary}
            onClick={() => {
              if (error !== 400) setSource(undefined)
              check()
            }}
          >
            {t('Check again', '重新核对')}
          </button>
        </div>
      )}
    </>
  )
  if (source && !source.form) {
    const { row } = source
    return (
      <>
        <div className="row">
          <div>
            <h1>{t('Check the match', '核对匹配')}</h1>
            <p>{t('Resolve identity before starting any model tasks.', '请先核对物种身份。')}</p>
          </div>
          <div className="row">
            <button className={css.secondary} onClick={() => setSource(undefined)}>
              {t('Back', '返回')}
            </button>
            {!row.species && (
              <button
                key="enter-manually"
                type="button"
                className={css.secondary}
                onClick={() => setSource({ row, form: startForm(row.name) })}
              >
                {t('Enter manually', '手动录入')}
              </button>
            )}
          </div>
        </div>
        <div className={css.path}>
          {[
            t('01 Find species', '01 查找物种'),
            t('02 Confirm sources', '02 核对出处'),
            t('03 Generate draft', '03 生成草稿'),
            t('04 Review suggestions', '04 复核建议'),
          ].map((step, i) => (
            <small key={i} aria-current={i === 1 ? 'step' : undefined}>
              {step}
            </small>
          ))}
        </div>
        <Match
          t={t}
          query={row.name}
          result={{
            status: row.state === 'conflict' ? 'ambiguous' : row.species ? 'existing' : 'missing',
            records: row.species ? [row.species] : [],
          }}
          view={(record) => view(record, batch!.id)}
        />
      </>
    )
  }
  if (source?.form)
    return (
      <>
        <div className="row">
          <h1>
            {source.row.state === 'conflict'
              ? t('Resolve mapping conflict', '处理映射冲突')
              : t('Add a source', '补录出处')}
          </h1>
          <div className="row">
            <button
              className={css.secondary}
              disabled={busy}
              onClick={() => {
                if (canDiscard()) setSource(undefined)
              }}
            >
              {t('Back', '返回')}
            </button>
            <button className={primary} disabled={busy || error !== undefined} form="source">
              {t('Check and generate', '核对并生成')}
            </button>
          </div>
        </div>
        {feedback}
        <SourceForm
          t={t}
          query={source.row.name}
          form={source.form}
          change={(form) => setSource({ ...source, form })}
          candidate={false}
          busy={busy}
          save={(draft) => void submit({ requestId: crypto.randomUUID(), line: source.row.line, draft })}
        />
      </>
    )
  function closeCreate() {
    if (!waiting && canDiscard()) {
      setCreating(false)
      if (!submission) setText('')
    }
  }
  function openBatch(target?: string) {
    setBatch(undefined)
    check()
    navigate(target)
  }
  return (
    <div className={`${ui.workflow} ${ui.editor}`}>
      {!creating && feedback}
      {notice && batch && (
        <BatchDialog
          t={t}
          notice={notice}
          batch={batch}
          close={() => setNotice(undefined)}
          submit={submit}
        />
      )}
      {id ? (
        batch?.id === id ? (
          <BatchRows
            t={t}
            batch={batch}
            busy={busy || error !== undefined}
            retry={(action) =>
              'module' in action ? setNotice({ kind: 'retry', action }) : void submit(action)
            }
            check={check}
            resolve={(row) => setSource({ row })}
            open={(row) =>
              row.state === 'pending'
                ? setNotice({ kind: 'task', line: row.line })
                : row.state === 'duplicate'
                  ? setSource({ row })
                  : row.species && edit(row.species, batch.id)
            }
          />
        ) : (
          !error && <p role="status">{t('Loading…', '加载中…')}</p>
        )
      ) : list ? (
        <BatchList t={t} batches={list.batches} open={openBatch} />
      ) : (
        !error && <p role="status">{t('Loading…', '加载中…')}</p>
      )}
      <ActionBar className={ui.footer}>
        <div className={ui.buttons}>
          {id ? (
            <button
              className={css.secondary}
              disabled={busy || !!submission}
              onClick={() => openBatch()}
            >
              {t('Back to batches', '返回批次列表')}
            </button>
          ) : (
            <button
              className={primary}
              disabled={busy || !!submission || error !== undefined}
              onClick={() => setCreating(true)}
            >
              {t('Create batch', '创建批次')}
            </button>
          )}
        </div>
      </ActionBar>
      {creating && (
        <Modal title={t('Create batch', '创建批次')} close={closeCreate}>
          <form
            className={css.stack}
            onSubmit={(event) => {
              event.preventDefault()
              if (names.length && !invalid) void submit()
            }}
          >
            <label>
              {t('Scientific names · one per line', '学名 · 每行一个')}
              <textarea
                required
                rows={7}
                placeholder={'Vulpes vulpes\nLynx lynx'}
                value={text}
                disabled={waiting || !!submission}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            {invalid ? (
              <p role="alert">
                {t('Up to 100 names, 160 characters each.', '最多 100 个学名，每行最多 160 个字符。')}
              </p>
            ) : (
              <small>
                {names.length} / 100 ·{' '}
                {t(
                  'Duplicates are skipped. Only confirmed matches generate suggestions.',
                  '自动跳过重复项，仅为匹配明确的新物种生成建议。',
                )}
              </small>
            )}
            <p>
              {t(
                'AI tasks run in the background and may incur costs. No artwork or automatic publishing.',
                'AI 任务在后台执行，可能产生费用。不会自动绘图或发布。',
              )}
            </p>
            {feedback}
            <div className={css.actions}>
              <button
                data-cancel
                type="button"
                disabled={waiting}
                className={css.secondary}
                onClick={closeCreate}
              >
                {t('Cancel', '取消')}
              </button>
              <button
                className={primary}
                title={
                  !names.length
                    ? t('Enter at least one scientific name.', '请至少输入一个学名。')
                    : undefined
                }
                disabled={busy || !!submission || !names.length || invalid || error !== undefined}
              >
                {waiting ? t('Creating…', '创建中…') : t('Create', '创建')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
