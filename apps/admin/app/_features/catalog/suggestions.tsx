import { ActionBar } from '../../_ui/action-bar'
import { useEffect, useState } from 'react'
import { CompareSuggestions } from './compare-suggestions'
import { primary, type Editing, type Generate, type Generation } from './editing'
import type { Species, Translate } from './identity'
import css from './catalog.module.css'
import ui from './species.module.css'
import styles from './suggestions.module.css'

type Group = Exclude<Generate['module'], 'all'>

export function Suggestions({
  editing,
  t,
  record,
  back,
  invalidStats,
  openSources,
}: {
  editing: Editing
  t: Translate
  record: Species
  back: () => void
  invalidStats: boolean
  openSources: () => void
}) {
  const [state, setState] = useState<Generation>()
  const [request, setRequest] = useState<Generate>()
  const [review, setReview] = useState(false)
  const [active, select] = useState<Group>('guide')
  const [scope, setScope] = useState<Generate['module']>('all')
  const { suggestions, draft, busy, message, dirty } = editing
  const { speciesId } = record
  const { version } = draft!
  function load(command?: Generate) {
    setRequest(command)
    suggestions(
      speciesId,
      (result) => {
        setState(result)
        setRequest(undefined)
        if ((command || state?.job?.status === 'pending') && result.status === 'ok') {
          setReview(true)
          const group = command?.module ?? result.job?.module
          select(!group || group === 'all' ? 'guide' : group)
        }
        window.scrollTo(0, 0)
      },
      command,
    )
  }
  useEffect(() => {
    load()
  }, [])
  const job = state?.job
  const pending = job?.status === 'pending' || !!request
  const comparing = review && job && !pending
  const step = pending ? 1 : comparing ? 2 : 0
  const preset = (comparing || pending) && job ? job.preset : state?.preset
  const modules = {
    guide: t('Field guide', '图鉴资料'),
    facts: t('Facts', '小知识'),
    clues: t('Discovery clues', '发现线索'),
    scores: t('Game attributes', '游戏属性'),
  }
  const descriptions = {
    guide: t('Introduction and trait in English and Chinese', '中英文物种说明和性状'),
    facts: t('5–10 bilingual facts', '5–10 条双语小知识'),
    clues: t('3–5 anonymous bilingual clues', '3–5 条双语匿名线索'),
    scores: t('Rarity, six attributes and OVR', '稀有度、六维属性和 OVR'),
  }
  const moduleName = (key: Generate['module']) =>
    key === 'all' ? t('All groups', '全部内容') : modules[key]
  const keys = Object.keys(modules) as (keyof typeof modules)[]
  const running = request?.module ?? (pending ? job?.module : undefined)
  const ready = keys.filter(
    (key) => running !== 'all' && running !== key && job?.suggestions[key] && !job.failed.includes(key),
  )

  const generate = (module: Generate['module']) =>
    load({ module, version, requestId: crypto.randomUUID() })
  const canGenerate = !!state?.source && state.status !== 'source'
  const retry = job?.failed.includes(active)
  return (
    <>
      <ol className={ui.steps} aria-label={t('AI assistance steps', 'AI 辅助步骤')}>
        {[
          t('Choose content', '确认生成内容'),
          t('Generate suggestions', '生成建议'),
          t('Review and apply', '对比并采纳'),
        ].map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined}>
            <span>0{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {!request && state?.status === 'ok' && state.receipt && state.receipt.id !== job?.id && (
        <div className="note warn" role="status">
          {t('Original task', '原任务')} {state.receipt.id} · {t('Draft', '草稿')}{' '}
          {state.receipt.version} ·{' '}
          {state.receipt.charge === null ? t('Pending', '待核对') : '$' + state.receipt.charge / 1000000}
          . {t('Showing the latest task below.', '下方显示最新任务。')}
        </div>
      )}
      {!request && state?.status === 'budget' && (
        <p role="alert">
          {t(
            'Catalog budget exhausted. Check Usage & Budget. No call made.',
            '制作预算不足，未发起调用。请核对预算设置。',
          )}
        </p>
      )}
      {!request && state?.status === 'conflict' && (
        <p role="alert">
          {t('Draft changed. Check the latest task before retrying.', '草稿已更新，请先核对最新任务。')}
        </p>
      )}

      {state && !canGenerate && (
        <p role="alert">
          {t('Verify the source before generating.', '请先在「出处与分布」核对资料来源。')}
        </p>
      )}
      {pending ? (
        <section role="status">
          <div className={ui.bar}>
            <h2>
              {busy
                ? t('Generating suggestions…', '正在生成建议…')
                : t('Check generation status', '等待核对生成结果')}
            </h2>
            <b>
              {ready.length} / 4 {t('groups ready', '组已就绪')}
            </b>
          </div>
          <div className={css.lines}>
            {keys.map((key) => (
              <div key={key}>
                {modules[key]}
                <b>
                  {ready.includes(key)
                    ? t('Ready', '已就绪')
                    : job?.failed.includes(key) && running !== key && running !== 'all'
                      ? t('Failed', '失败')
                      : t('Pending', '待核对')}
                </b>
              </div>
            ))}
          </div>
          <small>
            {t(
              'If interrupted, check the original task before starting another.',
              '连接中断时，请核对原任务，无需重新生成。',
            )}
          </small>
        </section>
      ) : comparing && job ? (
        <fieldset disabled={busy} className={css.stack}>
          <CompareSuggestions
            key={job.id}
            editing={editing}
            t={t}
            job={job}
            active={active}
            select={select}
            modules={modules}
          />
        </fieldset>
      ) : state ? (
        <section>
          <div className={ui.bar}>
            <h2>{t('Generation scope', '生成范围')}</h2>
            {job && (
              <label className={styles.scope}>
                {t('Generate', '生成内容')}
                <select
                  disabled={busy}
                  value={scope}
                  onChange={(e) => setScope(e.target.value as Generate['module'])}
                >
                  {(['all', ...keys] as const).map((key) => (
                    <option key={key} value={key}>
                      {moduleName(key)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className={styles.groups}>
            {keys.map((key) => (
              <div key={key} data-selected={scope === 'all' || scope === key}>
                <b>{modules[key]}</b>
                <small>{descriptions[key]}</small>
                <span>
                  {scope === 'all' || scope === key
                    ? t('Included', '本次生成')
                    : t('Keep previous', '保留已有建议')}
                </span>
              </div>
            ))}
          </div>
          <p>
            {t(
              'Generation creates a draft version. Only suggestions you apply change the content.',
              '生成会新增草稿版本。只有你采纳的建议才会改动内容。',
            )}
          </p>
        </section>
      ) : null}
      {preset && (
        <details className={styles.details}>
          <summary>
            {job || request
              ? t('Task details and cost', '任务明细与费用')
              : t('Generation settings', '生成设置')}
            {job && !request && (
              <span>
                {' '}
                · {moduleName(job.module)} · {job.startedAt.slice(0, 16).replace('T', ' ')} UTC ·{' '}
                {job.charge == null ? t('Pending', '费用待核对') : '$' + job.charge / 1000000}
              </span>
            )}
          </summary>
          <div className={css.lines}>
            {(job || request) && (
              <>
                <div>
                  {t('Task ID', '任务编号')}
                  <b>{request?.requestId ?? job?.id}</b>
                </div>
                <div>
                  {t('Draft version', '草稿版本')}
                  <b>
                    {request?.version ?? job?.version} ·{' '}
                    {moduleName(request?.module ?? job?.module ?? 'all')}{' '}
                    {!request && '#' + job?.attempt}
                  </b>
                </div>
              </>
            )}
            <div>
              {t('Model', '模型')}
              <b>{preset.model}</b>
            </div>
            <div>
              {t('Catalog rules', '规则')}
              <b>
                {preset.rules} · Prompt {preset.prompt} · Skill {preset.skill}
              </b>
            </div>
          </div>
        </details>
      )}
      <ActionBar className={ui.footer}>
        <button disabled={busy} className={css.secondary} onClick={back}>
          {t('Back to list', '返回列表')}
        </button>
        {message ?? (
          <small className={dirty ? ui.unsaved : undefined}>
            {invalidStats
              ? t('Correct the game attributes before saving.', '请先修正游戏属性。')
              : dirty
                ? t('Unsaved draft changes', '草稿有未保存的修改')
                : comparing
                  ? t('Apply individual values, then save the draft.', '逐项采纳后，点击保存草稿。')
                  : !pending && job
                    ? t(
                        'Review existing suggestions without a new request.',
                        '查看已有建议不会重新生成。',
                      )
                    : null}
          </small>
        )}
        <div className={ui.buttons}>
          {pending ? (
            <button className={primary} disabled={busy} onClick={() => load(request)}>
              {t('Check original task', '核对原任务')}
            </button>
          ) : !state ? (
            <button className={primary} disabled={busy} onClick={() => load()}>
              {t('Retry', '重试')}
            </button>
          ) : comparing ? (
            <>
              <button
                className={css.secondary}
                disabled={busy}
                onClick={() => {
                  setScope('all')
                  setReview(false)
                  editing.clear()
                }}
              >
                {t('Choose content', '选择生成内容')}
              </button>
              {canGenerate && (
                <button disabled={busy} className={css.secondary} onClick={() => generate(active)}>
                  {retry ? t('Retry', '重试') : t('Regenerate', '重新生成')} · {modules[active]}
                </button>
              )}
              <button
                className={primary}
                disabled={busy || !dirty || invalidStats}
                title={
                  !dirty
                    ? t('No changes', '尚无修改')
                    : invalidStats
                      ? t('Check the six scores.', '请检查六项属性。')
                      : undefined
                }
                onClick={() => editing.saveDraft(speciesId)}
              >
                {t('Save draft', '保存草稿')}
              </button>
            </>
          ) : (
            <>
              {job && (
                <button className={css.secondary} disabled={busy} onClick={() => setReview(true)}>
                  {t('Review existing suggestions', '查看已有建议')}
                </button>
              )}
              {canGenerate ? (
                <button className={primary} disabled={busy} onClick={() => generate(scope)}>
                  {t('Generate with AI', '生成建议')}
                </button>
              ) : (
                <button className={primary} disabled={busy} onClick={openSources}>
                  {t('Check sources', '核对出处')}
                </button>
              )}
            </>
          )}
        </div>
      </ActionBar>
    </>
  )
}
