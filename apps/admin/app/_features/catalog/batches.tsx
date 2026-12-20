import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import { primary, type Editing } from './editing'
import { startForm, type Form, type Translate, type Species } from './identity'
import { Match } from './checks'
import { BatchDialog, type Notice } from './batch-dialog'
import { SourceForm } from './source'
import { BatchHistory, BatchRows } from './batch-progress'
import { Sections, type OpenSection } from './sections'
import css from './catalog.module.css'
import s from './batches.module.css'

type Schemas = components['schemas']
type Batch = Schemas['Batch']
type Row = Schemas['BatchRow']

export function Batches({
  t,
  title,
  id,
  history,
  navigate,
  openSection,
  create,
  edit,
  view,
  recheck,
  editing,
}: {
  t: Translate
  title: string
  id?: string
  history: boolean
  navigate: (history: boolean, id?: string) => void
  openSection: OpenSection
  create: () => void
  edit: (record: Species, id: string) => void
  view: (record: Species, id: string) => void
  recheck: () => void
  editing: Editing
}) {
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
        const target = submission?.requestId ?? id ?? result.data.batches[0]?.id
        if (!target) return
        if (history && !submission) {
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
        setBatch(data.data)
        if (submission) {
          if (submission.creating) setText('')
          setSubmission(undefined)
        }
        if (submission || !id) navigate(false, data.data.id)
        else if (data.data.running) timer = setTimeout(load, 2000)
      } catch {
        if (!signal.aborted) fail(503)
      }
    }
    void load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [id, submission, history, refresh, error, waiting, source])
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
      setBatch(result.data)
      if (!action) {
        setText('')
        setNotice({ kind: 'queued' })
      } else if ('module' in action && result.data.rows[action.line - 1]?.state !== 'budget') {
        setNotice({ kind: 'retried', module: action.module })
      }
      setSubmission(undefined)
      setSource(undefined)
      navigate(false, result.data.id)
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
                    'Batch not found. Check history before submitting.',
                    '未找到批次，请先核对历史记录。',
                  )
                : t('Unable to confirm. Check the original request.', '结果不明，请先核对原请求。')}
          <button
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
            <button className={css.secondary} disabled={busy} onClick={() => setSource(undefined)}>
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
  const latest = list?.batches[0]
  const preset = list?.preset
  return (
    <>
      <div className="row">
        <div>
          <h1>{title}</h1>
          <p>
            {history
              ? t('Background tasks', '后台任务')
              : t(
                  'Each name uses the same source checks and AI workflow as a single draft.',
                  '逐行核对来源，沿用单建的建议生成流程。',
                )}
          </p>
        </div>
        <div className="row">
          <button
            className={css.secondary}
            disabled={busy}
            onClick={() => {
              check()
              navigate(!history, batch?.id ?? id)
            }}
          >
            {history ? t('Back to batches', '返回批次') : t('History', '历史记录')}
          </button>
          {!history && (
            <button className={css.secondary} onClick={create} disabled={busy}>
              {t('New species', '新建物种')}
            </button>
          )}
        </div>
      </div>
      <Sections
        t={t}
        current="batches"
        busy={busy || !!submission}
        open={(section) => (section === 'batches' && !history ? check() : openSection(section))}
      />
      {feedback}
      {notice && batch && (
        <BatchDialog
          t={t}
          notice={notice}
          batch={batch}
          close={() => setNotice(undefined)}
          submit={submit}
        />
      )}
      {history ? (
        <BatchHistory
          t={t}
          batches={list?.batches ?? []}
          open={(target) => {
            setBatch(undefined)
            check()
            navigate(false, target)
          }}
        />
      ) : (
        <div className={s.layout}>
          <div className={css.stack}>
            {batch ? (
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
              <section>
                <h2>{!list || latest ? t('Loading…', '加载中…') : t('No batches yet', '还没有批次')}</h2>
              </section>
            )}
            {preset && (
              <div className={s.presets}>
                <h3>{t('System presets', '系统预设')}</h3>
                {t('Catalog rules ', '图鉴规则 ')}
                {preset.rules} · {t('Prompt ', '提示词 ')}
                {preset.prompt} · {t('Species skill ', '物种技能 ')}
                {preset.skill}
                <small>{t('Applied automatically.', '自动应用。')}</small>
              </div>
            )}
          </div>
          <div className={css.stack}>
            <section>
              <h2>{t('Create a batch', '创建批次')}</h2>
              <label>
                {t('Scientific names · one per line', '学名 · 每行一个')}
                <textarea
                  rows={4}
                  value={text}
                  disabled={waiting || !!submission}
                  onChange={(event) => setText(event.target.value)}
                />
              </label>
              <small>
                {invalid
                  ? t('Up to 100 names, 160 characters each.', '最多 100 个学名，每行最多 160 个字符。')
                  : t(
                      'Check sources and duplicates first. Only unambiguous new matches proceed.',
                      '先查重和核对出处。只有匹配明确的新物种才会生成建议。',
                    )}
              </small>
              <div className={css.plate}>
                <h3>{t('Generate with AI', '生成建议')}</h3>
                {t(
                  'Bilingual guide, traits, facts, clues, rarity and scores. Artwork is handled separately.',
                  '生成双语介绍、性状、知识、线索、稀有度和数值建议。绘图需独立操作。',
                )}
              </div>
              <button
                className={primary}
                disabled={busy || !!submission || !names.length || invalid || error !== undefined}
                onClick={() => void submit()}
              >
                {t('Start batch', '开始批建')}
              </button>
            </section>
            <div className="note">
              {t(
                'Tasks run in the background. Retry failed modules individually. Existing species stay unchanged.',
                '任务在后台执行。只重试失败模块，保留已有物种。',
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
