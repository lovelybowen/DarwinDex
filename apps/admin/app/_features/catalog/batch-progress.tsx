import type { components } from '@darwindex/contracts/admin'
import type { Translate } from './identity'
import css from './catalog.module.css'
import s from './batches.module.css'

type Batch = components['schemas']['Batch']
type Row = components['schemas']['BatchRow']
type Action = components['schemas']['BatchAction']

function attention(b: Batch) {
  return b.total - b.ready - b.running - b.skipped
}

export function BatchList({
  t,
  batches,
  open,
}: {
  t: Translate
  batches: Batch[]
  open: (id: string) => void
}) {
  return (
    <section className={s.batchList}>
      <div className={css.scroll}>
        <table className={s.history} aria-label={t('Batch list', '批次列表')}>
          <thead>
            <tr>
              <th>{t('Batch', '批次')}</th>
              <th>{t('Submitted · UTC', '提交时间 · UTC')}</th>
              <th>{t('Names', '学名数')}</th>
              <th>{t('Progress', '进度')}</th>
              <th>{t('Ready', '待复核')}</th>
              <th>{t('Skipped', '已跳过')}</th>
              <th>{t('Status', '状态')}</th>
              <th>{t('Actions', '操作')}</th>
            </tr>
          </thead>
          <tbody>
            {batches.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className={css.empty}>
                    <h2>{t('No batches yet', '还没有批次')}</h2>
                    <small>
                      {t(
                        'Choose Create batch below to enter scientific names.',
                        '点击下方「创建批次」，每行输入一个物种学名。',
                      )}
                    </small>
                  </div>
                </td>
              </tr>
            )}
            {batches.map((b) => (
              <tr key={b.id}>
                <td>#{b.number}</td>
                <td>{b.submitted.slice(0, 16).replace('T', ' ')}</td>
                <td>{b.total}</td>
                <td>
                  {b.total - b.running} / {b.total}
                </td>
                <td>{b.ready}</td>
                <td>{b.skipped}</td>
                <td>
                  <span className={b.running || attention(b) ? css.paused : css.published}>
                    {b.running
                      ? t('Running', '执行中')
                      : b.failed
                        ? b.failed + t(' failed', ' 项失败')
                        : attention(b)
                          ? t('Needs attention', '待处理')
                          : t('Completed', '已完成')}
                  </span>
                </td>
                <td>
                  <button onClick={() => open(b.id)}>{t('View', '查看')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function BatchRows({
  t,
  batch,
  busy,
  retry,
  open,
  resolve,
  check,
}: {
  t: Translate
  batch: Batch
  busy: boolean
  retry: (action: Action) => void
  open: (row: Row) => void
  resolve: (row: Row) => void
  check: () => void
}) {
  const statuses = {
    queued: t('Queued', '排队中'),
    pending: t('Generating', '生成中'),
    ready: t('Ready to review', '待复核'),
    missing: t('Missing source', '缺少出处'),
    conflict: t('Mapping conflict', '映射冲突'),
    duplicate: t('Skipped · Duplicate', '已跳过 · 重复'),
    budget: t('Budget exhausted', '预算不足'),
    partial: t('Module failed', '模块失败'),
  }
  const modules = moduleNames(t)
  return (
    <section>
      <h2>
        {t('Batch ', '批次 ')}
        {batch.number} · {batch.total}
        {t(' names', ' 个学名')}
      </h2>
      <div className={css.scroll}>
        <table className={s.rows}>
          <thead>
            <tr>
              <th>{t('Scientific name', '学名')}</th>
              <th>{t('Status', '状态')}</th>
              <th>{t('Next step', '下一步')}</th>
            </tr>
          </thead>
          <tbody>
            {batch.rows.map((row) => {
              const { line, state, species, calls } = row
              const receipt = calls.at(-1)
              const retries =
                state === 'budget' && receipt ? [receipt.module] : state === 'partial' ? row.failed : []
              return (
                <tr key={line}>
                  <td>
                    <i>{row.name}</i>
                  </td>
                  <td>
                    <span className={s[state]}>{statuses[state]}</span>
                    {row.superseded && <small>{t('Newer task in editor', '编辑页已有新任务')}</small>}
                    {calls.length > 0 && (
                      <details>
                        <summary>{t('Costs', '费用')}</summary>
                        {calls.map((call) => (
                          <small key={call.id}>
                            {modules[call.module]} · {call.id}
                            <br />
                            {t('Reserved', '预留')} {call.reserved ?? '-'} ·{' '}
                            <b className={s.amount}>
                              {t('Actual', '实耗')}{' '}
                              {call.charge ??
                                (call.status === 'budget' ? '-' : t('Unsettled', '未结算'))}{' '}
                              {t('micro USD', '微美元')}
                            </b>
                          </small>
                        ))}
                      </details>
                    )}
                  </td>
                  <td>
                    {species && (
                      <button disabled={busy} onClick={() => open(row)}>
                        {state === 'duplicate'
                          ? t('Check match', '查看原记录')
                          : state === 'pending'
                            ? t('View task', '查看任务')
                            : t('Edit draft', '编辑草稿')}
                      </button>
                    )}
                    {state === 'queued' && (
                      <button
                        disabled={busy}
                        onClick={() => retry({ requestId: crypto.randomUUID(), line })}
                      >
                        {t('Resume', '继续')}
                      </button>
                    )}
                    {state === 'pending' && (
                      <button disabled={busy} onClick={check}>
                        {t('Check result', '核对结果')}
                      </button>
                    )}
                    {(state === 'missing' || state === 'conflict') && (
                      <button disabled={busy} onClick={() => resolve(row)}>
                        {state === 'missing' ? t('Inspect', '补录出处') : t('Resolve', '处理冲突')}
                      </button>
                    )}
                    {receipt &&
                      !row.superseded &&
                      retries.map((module) => (
                        <button
                          key={module}
                          disabled={busy}
                          onClick={() =>
                            retry({ requestId: crypto.randomUUID(), line, module, receipt: receipt.id })
                          }
                        >
                          {t('Retry · ', '重试 · ')}
                          {modules[module]}
                        </button>
                      ))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="note warn">
        {batch.ready}
        {t(' ready', ' 待复核')} · {batch.running}
        {t(' running', ' 执行中')} · {batch.skipped}
        {t(' skipped', ' 已跳过')} · {attention(batch)}
        {t(' need attention. No entries published.', ' 待处理。未发布任何内容。')}
      </div>
    </section>
  )
}

export function moduleNames(t: Translate) {
  return {
    all: t('All', '全部'),
    guide: t('Guide', '介绍和性状'),
    clues: t('Clues', '线索'),
    facts: t('Facts', '知识'),
    scores: t('Scores', '数值'),
  }
}
