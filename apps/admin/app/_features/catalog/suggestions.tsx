import { useEffect, useState } from 'react'
import { CompareSuggestions } from './compare-suggestions'
import { Conflict } from './conflict'
import { primary, type Editing, type Generate, type Generation } from './editing'
import type { Species, Translate } from './identity'
import css from './catalog.module.css'

export function Suggestions({
  editing,
  t,
  record,
  name,
  initial,
  back,
  openSources,
}: {
  editing: Editing
  t: Translate
  record: Species
  name: string
  initial: 'new' | 'review'
  back: () => void
  openSources: () => void
}) {
  const [state, setState] = useState<Generation>()
  const [request, setRequest] = useState<Generate>()
  const [review, setReview] = useState(initial === 'review')
  const { suggestions, draft, busy, message, saveDraft, latest } = editing
  const { speciesId, scientificName } = record
  const { version } = draft!
  function load(command?: Generate) {
    setRequest(command)
    suggestions(
      speciesId,
      (result) => {
        setState(result)
        setRequest(undefined)
        if (command && result.status === 'ok') setReview(true)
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
  const source = comparing ? job.source : state?.source
  const preset = comparing ? job.preset : state?.preset
  const modules = {
    guide: t('Bilingual introduction & trait', '双语说明和性状'),
    facts: t('Facts', '小知识'),
    scores: t('Rarity & attributes', '稀有度与属性'),
    clues: t('Discovery clues', '发现线索'),
  }
  const keys = Object.keys(modules) as (keyof typeof modules)[]
  const ready = keys.filter((key) => job?.suggestions[key] && !job.failed.includes(key)).length
  const generate = (module: Generate['module']) =>
    load({ module, version, requestId: crypto.randomUUID() })
  const details = (
    <div className={css.stack}>
      {job && (
        <section>
          <h2>{t('Task details', '任务信息')}</h2>
          <div className={css.lines}>
            <div>
              {t('Draft', '草稿')}
              <b>
                {job.version} · {job.module} · #{job.attempt}
              </b>
            </div>
            <div>
              {t('Started', '开始')}
              <b>{job.startedAt.slice(0, 16).replace('T', ' ')} UTC</b>
            </div>
            <div>
              {t('Catalog cost', '制作费用')}
              <b>{job.charge === null ? t('Pending', '待核对') : '$' + job.charge / 1000000}</b>
            </div>
          </div>
          <small>{job.id}</small>
        </section>
      )}
      {preset && (
        <div>
          <small>
            {t('SYSTEM PRESETS', '系统预设')} · {preset.model}
          </small>
          {t('Catalog rules', '规则')} {preset.rules} · Prompt {preset.prompt} ·{' '}
          {t('Species skill', '物种技能')} {preset.skill}
        </div>
      )}
    </div>
  )
  const title = pending
    ? t('Generating draft', '正在生成草稿')
    : comparing
      ? t('Review AI draft', '复核 AI 草稿')
      : t('Confirm species', '确认物种')
  return (
    <div className={css.stack}>
      <div className="row">
        <div>
          <h1>{title}</h1>
          <small>
            {name} · {scientificName} · {t('Draft', '草稿')} {version}
          </small>
        </div>
        <div className={css.actions}>
          {comparing && (
            <>
              <button disabled={busy} className={css.secondary} onClick={openSources}>
                {t('Sources & range', '出处与分布')}
              </button>
              <button disabled={busy} className={css.secondary} onClick={() => saveDraft(speciesId)}>
                {t('Save draft', '保存草稿')}
              </button>
            </>
          )}
          <button disabled={busy} className={comparing ? primary : css.secondary} onClick={back}>
            {comparing ? t('Edit draft', '编辑草稿') : t('Back', '返回')}
          </button>
          {pending ? (
            <button disabled={busy} className={css.secondary} onClick={() => load(request)}>
              {t('Check original task', '核对原任务')}
            </button>
          ) : (
            !comparing && (
              <>
                {job && (
                  <button disabled={busy} className={css.secondary} onClick={() => setReview(true)}>
                    {t('AI review', '复核建议')}
                  </button>
                )}
                <button className={primary} disabled={busy || !source} onClick={() => generate('all')}>
                  {t('Generate with AI', '生成建议')}
                </button>
              </>
            )
          )}
        </div>
      </div>
      <div className={css.path}>
        <span>{t('01 Find species', '01 查找物种')}</span>
        <span aria-current={!pending && !comparing ? 'step' : undefined}>
          {t('02 Confirm sources', '02 确认出处')}
        </span>
        <span aria-current={pending ? 'step' : undefined}>{t('03 Generate draft', '03 生成草稿')}</span>
        <span aria-current={comparing ? 'step' : undefined}>
          {t('04 Review suggestions', '04 复核建议')}
        </span>
      </div>
      {message}
      {state?.status === 'budget' && (
        <p role="alert">{t('Catalog budget exhausted. No call made.', '制作预算不足，未发起调用。')}</p>
      )}
      {state?.status === 'conflict' && (
        <p role="alert">
          {t('Draft changed. Check the latest task before retrying.', '草稿已更新，请先核对最新任务。')}
        </p>
      )}
      {!state && !busy && (
        <button className={css.secondary} onClick={() => load()}>
          {t('Retry', '重试')}
        </button>
      )}
      {state && !state.source && (
        <p role="alert">
          {t('Check the source and species match before generating.', '请先核对物种和出处。')}
        </p>
      )}
      {pending ? (
        <div className={css.split}>
          <div className={css.stack}>
            <section role="status">
              <h2>
                {request
                  ? t('Checking task', '核对任务中')
                  : ready + ' / 4 ' + t('modules ready', '项已就绪')}
              </h2>
              <div className={css.lines}>
                {keys.map((key) => (
                  <div key={key}>
                    {modules[key]}
                    <b>
                      {(!request || (request.module !== 'all' && request.module !== key)) &&
                      job?.suggestions[key] &&
                      !job.failed.includes(key)
                        ? t('Ready', '已就绪')
                        : t('Pending', '待核对')}
                    </b>
                  </div>
                ))}
              </div>
            </section>
            <div className="note">
              {t(
                'The live catalog is unchanged. Check this task if the connection drops.',
                '线上资料不变。连接中断时请核对原任务。',
              )}
            </div>
          </div>
          {details}
        </div>
      ) : comparing ? (
        <fieldset disabled={busy} className={css.stack}>
          <CompareSuggestions
            t={t}
            editing={editing}
            job={job}
            retry={(key) => (
              <div className="row">
                {!job.failed.includes(key) ? (
                  <small>{t('AI suggestion', 'AI 建议')}</small>
                ) : (
                  <p role="alert">
                    {t('Failed. Other modules are safe.', '生成失败，其他内容已保留。')}
                  </p>
                )}
                <button
                  className={css.secondary}
                  disabled={!state?.source}
                  onClick={() => generate(key)}
                >
                  {!job.failed.includes(key) ? t('Regenerate', '重新生成') : t('Retry', '重试')} ·{' '}
                  {modules[key]}
                </button>
              </div>
            )}
          />
          <div className={css.split}>
            {details}
            <section>
              <h2>{t('Source record', '出处记录')}</h2>
              <small>{t('Local sample · $0.001 per request', '本地样例，每次 0.001 美元')}</small>
              {source?.provider} · {source?.externalId} · {source?.version} · {source?.date}
            </section>
          </div>
        </fieldset>
      ) : (
        state && (
          <div className={css.columns}>
            <div className={css.stack}>
              <section>
                <h2>{t('Taxonomic match', '物种匹配')}</h2>
                <div className={css.plate}>
                  <strong>{name}</strong>
                  <i>{scientificName}</i>
                  {record.sourceIds.join(' · ')}
                </div>
                <div className={css.lines}>
                  <div>
                    {t('Synonyms for review', '待核对名称')}
                    <b>{record.synonyms.join(' · ') || '-'}</b>
                  </div>
                </div>
              </section>
              <section>
                <h2>{t('Source material', '资料出处')}</h2>
                {source && (
                  <div className={css.lines}>
                    <div>
                      {source.provider} · {source.externalId}
                      <b>
                        {source.version} · {source.date}
                      </b>
                    </div>
                    <div>
                      {source.license}
                      <b>{source.attribution}</b>
                    </div>
                    <div>
                      {t('Processing', '加工')}
                      <b>{source.processing}</b>
                    </div>
                  </div>
                )}
                <button disabled={busy} onClick={openSources}>
                  {t('Inspect source records', '查看出处记录')}
                </button>
              </section>
            </div>
            <div className={css.stack}>
              <section>
                <h2>{t('Generate together', '一起生成')}</h2>
                <div className={css.lines}>
                  <div>
                    {modules.guide}
                    <b>{t('1 each per language', '每种语言各一条')}</b>
                  </div>
                  <div>
                    {modules.facts} · {modules.clues}
                    <b>5–10 · 3–5</b>
                  </div>
                  <div>
                    {modules.scores}
                    <b>{t('Tier + 6 attributes', '稀有度和六维')}</b>
                  </div>
                </div>
              </section>
              {details}
              <div className="note">
                {t(
                  'Local sample · $0.001 catalog budget per request. No artwork or publication.',
                  '本地样例，每次占用制作预算 0.001 美元。不绘图或发布。',
                )}
              </div>
            </div>
          </div>
        )
      )}
      {latest && <Conflict editing={editing} t={t} />}
    </div>
  )
}
