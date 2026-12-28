import type { Intake } from './batches'
import type { Translate } from './identity'
import type { Work } from './library-data'
import s from './library.module.css'

export function Progress({
  work,
  t,
  open,
  refresh,
}: {
  work: Work
  t: Translate
  open: (input: Intake) => void
  refresh: () => void
}) {
  const { row } = work
  const { state, line } = row
  const receipt = row.calls.at(-1)
  const modules = {
    guide: t('Guide', '介绍和性状'),
    facts: t('Facts', '小知识'),
    clues: t('Clues', '线索'),
    scores: t('Scores', '属性'),
    all: t('All', '全部'),
  }
  const actions = state === 'budget' && receipt ? [receipt.module] : row.failed
  return (
    <div className={s.controls}>
      {state === 'missing' || state === 'conflict' ? (
        <>
          <small className={s.warn}>
            {state === 'missing' ? t('Missing source', '缺少出处') : t('Mapping conflict', '映射冲突')}
          </small>
          <button onClick={() => open({ kind: 'resolve', work })}>
            {state === 'missing' ? t('Add a source', '补录出处') : t('Resolve', '处理冲突')}
          </button>
        </>
      ) : state === 'queued' ? (
        <>
          <small>{t('Queued', '排队中')}</small>
          <button
            onClick={() =>
              open({ kind: 'retry', work, action: { line, requestId: crypto.randomUUID() } })
            }
          >
            {t('Resume', '继续生成')}
          </button>
        </>
      ) : state === 'pending' ? (
        <button onClick={refresh}>{t('Check result', '核对结果')}</button>
      ) : (
        <>
          <small className={s.warn}>
            {state === 'budget' ? t('Budget exhausted', '预算不足') : t('Generation failed', '生成失败')}
          </small>
          {receipt &&
            actions.map((module) => (
              <button
                key={module}
                onClick={() =>
                  open({
                    kind: 'retry',
                    work,
                    action: { line, module, receipt: receipt.id, requestId: crypto.randomUUID() },
                  })
                }
              >
                {t('Retry · ', '重试 · ')}
                {modules[module]}
              </button>
            ))}
        </>
      )}
    </div>
  )
}
