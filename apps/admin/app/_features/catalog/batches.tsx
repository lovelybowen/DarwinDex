import { Textarea } from '../../_ui/base/textarea'
import { Button } from '../../_ui/base/button'
import { useLeaveGuard } from '../../_lib/leave-guard'
import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { Modal, type Editing } from './editing'
import { startForm, type Form, type Translate } from './identity'
import { SourceForm } from './source'
import css from './catalog.module.css'
import type { Work } from './library-data'

type Schemas = components['schemas']
export type Intake =
  | { kind: 'new' }
  | { kind: 'resolve'; work: Work }
  | { kind: 'retry'; work: Work; action: Schemas['BatchAction'] }
export function IntakeDialog({
  t,
  input,
  manual,
  close,
  completed,
  recheck,
  editing,
}: {
  t: Translate
  input: Intake
  manual: () => void
  close: () => void
  completed: (id: string) => void
  recheck: () => void
  editing: Editing
}) {
  const creating = input.kind === 'new'
  const [text, setText] = useState('')
  const [form, change] = useState<Form>(() => startForm(creating ? '' : input.work.row.name))
  const [waiting, setWaiting] = useState(false)
  const [error, fail] = useState<number>()
  const [request, setRequest] = useState<string>()
  const busy = waiting || editing.busy
  const names = text
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean)
  const invalid = names.length > 100 || names.some((name) => name.length > 160)
  const [quote, estimate] = useState<Schemas['BatchEstimate']>()
  const [noQuote, unavailable] = useState(false)
  useEffect(() => {
    estimate(undefined)
    unavailable(false)
    if (!creating || invalid || !names.length) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      void api
        .POST('/v1/admin/batch-estimates', { body: { names }, signal: ctrl.signal })
        .then(({ data }) => {
          if (!ctrl.signal.aborted) {
            estimate(data)
            unavailable(!data)
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) unavailable(true)
        })
    }, 350)
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [text, creating])
  const dirty = creating
    ? !!text.trim()
    : input.kind === 'resolve' && JSON.stringify(form) !== JSON.stringify(startForm(input.work.row.name))
  const canDiscard = useLeaveGuard(dirty && !request, t)
  function cancel() {
    if (!waiting && canDiscard()) close()
  }
  async function submit(action?: Schemas['BatchAction']) {
    if (busy || request) return
    const requestId = action?.requestId ?? crypto.randomUUID()
    setRequest(requestId)
    setWaiting(true)
    fail(undefined)
    const signal = AbortSignal.timeout(15000)
    try {
      const response =
        action && !creating
          ? await api.POST('/v1/admin/batches/{id}/retry', {
              params: { path: { id: input.work.id } },
              body: action,
              signal,
            })
          : await api.POST('/v1/admin/batches', { body: { requestId, names, automatic: true }, signal })
      if (response.data) return completed(response.data.id)
      if (response.response.status < 500) setRequest(undefined)
      if ([401, 403].includes(response.response.status)) return recheck()
      fail(response.response.status)
    } catch {
      fail(503)
    } finally {
      setWaiting(false)
    }
  }
  async function check() {
    if (!request) {
      fail(undefined)
      return
    }
    setWaiting(true)
    try {
      const { data, response } = await api.GET('/v1/admin/operations/{id}', {
        params: { path: { id: request } },
        headers: { Accept: 'application/vnd.darwindex.batch+json' },
        signal: AbortSignal.timeout(15000),
      })
      if (data && 'rows' in data) return completed(data.id)
      if (response.status === 404) setRequest(undefined)
      fail(response.status)
    } catch {
      fail(503)
    } finally {
      setWaiting(false)
    }
  }
  const feedback = error !== undefined && (
    <div role="alert" className={css.actions}>
      {error === 400
        ? t('Check names and sources.', '请检查名称与出处。')
        : error === 409
          ? t('Draft changed. Refresh the library.', '资料已更新，请刷新物种库。')
          : error === 404
            ? t('Request not found. Check the library.', '未找到原请求，请核对物种库。')
            : t('Result unknown. Check the original request.', '结果未知，请核对原请求。')}
      <Button type="button" variant="outline" disabled={waiting} onClick={check}>
        {t('Check again', '重新核对')}
      </Button>
    </div>
  )
  if (input.kind === 'resolve')
    return (
      <Modal
        title={
          input.work.row.state === 'missing'
            ? t('Add a source', '补录出处')
            : t('Resolve mapping conflict', '处理映射冲突')
        }
        close={cancel}
      >
        <SourceForm
          t={t}
          query={input.work.row.name}
          form={form}
          change={change}
          candidate={false}
          busy={busy || !!request}
          save={(draft) =>
            void submit({ line: input.work.row.line, requestId: crypto.randomUUID(), draft })
          }
        />
        {feedback}
        <div className={css.actions}>
          <Button variant="outline" disabled={busy} onClick={cancel}>
            {t('Cancel', '取消')}
          </Button>
          <Button form="source" type="submit" disabled={busy || !!request}>
            {t('Check and generate', '核对并生成')}
          </Button>
        </div>
      </Modal>
    )
  if (input.kind === 'retry')
    return (
      <Modal title={input.work.row.name} close={cancel}>
        <p>
          {t(
            'Retry this item? Other results are kept. A model fee may apply.',
            '仅重试此项，保留其他结果。可能产生模型费用。',
          )}
        </p>
        {feedback}
        <div className={css.actions}>
          <Button data-cancel variant="outline" disabled={busy} onClick={cancel}>
            {t('Cancel', '取消')}
          </Button>
          <Button disabled={busy || !!request} onClick={() => submit(input.action)}>
            {t('Confirm retry', '确认重试')}
          </Button>
        </div>
      </Modal>
    )
  return (
    <Modal className="sm:max-w-2xl" title={t('New species', '新建物种')} close={cancel}>
      <form
        className={css.stack}
        onSubmit={(event) => {
          event.preventDefault()
          if (quote && names.length && !invalid) void submit()
        }}
      >
        <p className="text-sm">
          {t('Generate text and a silhouette without publishing.', '生成资料与剪影，不自动发布。')}
        </p>
        <label>
          {t('Common or scientific names · one per line', '中文名、英文名或学名 · 每行一个')}
          <Textarea
            className="mt-2 min-h-40 resize-y"
            required
            rows={7}
            placeholder={'Vulpes vulpes\nLynx lynx'}
            value={text}
            disabled={waiting || !!request}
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
        {feedback}
        {noQuote && <p role="alert">{t('Production channel unavailable', '制作渠道不可用')}</p>}
        {quote && (
          <div>
            <div className="grid gap-2 min-[440px]:grid-cols-3">
              {[
                [t('Matched', '匹配'), quote.matched],
                [t('Duplicates', '重复'), quote.duplicates],
                [t('Unresolved', '待处理'), quote.unresolved.length],
              ].map(([label, n]) => (
                <div
                  key={label}
                  role="group"
                  aria-label={String(label)}
                  className="flex items-center justify-between rounded-lg border bg-muted/50 px-3 py-1 min-[440px]:block min-[440px]:py-3"
                >
                  <span className="text-muted-foreground">{label}</span>
                  <b className="block text-xl">{n}</b>
                </div>
              ))}
            </div>
            {quote.unresolved.length > 0 && <small>{quote.unresolved.join(' · ')}</small>}
            <p className="mt-3 text-right font-semibold">
              {t('Estimated reserve up to', '预计最多预留')} $
              {(quote.reserveMicros / 1000000).toFixed(3)}
            </p>
          </div>
        )}
        <div className={css.actions}>
          {manual && (
            <Button type="button" className="mr-auto" variant="link" disabled={waiting} onClick={manual}>
              {t('Manual entry', '手动创建')}
            </Button>
          )}
          <Button data-cancel type="button" disabled={waiting} variant="outline" onClick={cancel}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            type="submit"
            title={
              !names.length
                ? t('Enter at least one scientific name.', '请至少输入一个学名。')
                : undefined
            }
            disabled={busy || !!request || !names.length || !quote || invalid || !!error}
          >
            {waiting ? t('Creating…', '创建中…') : t('Start generation', '开始生成')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
