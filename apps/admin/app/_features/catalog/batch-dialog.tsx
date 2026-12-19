import type { components } from '@darwindex/contracts/admin'
import { Modal, primary } from './editing'
import { moduleNames } from './batch-progress'
import type { Translate } from './identity'
import css from './catalog.module.css'
import s from './batches.module.css'

type Retry = Extract<components['schemas']['BatchAction'], { receipt: string }>
export type Notice =
  | { kind: 'queued' }
  | { kind: 'task'; line: number }
  | { kind: 'retry'; action: Retry }
  | { kind: 'retried'; module: Retry['module'] }

export function BatchDialog({
  t,
  notice,
  batch,
  close,
  submit,
}: {
  t: Translate
  notice: Notice
  batch: components['schemas']['Batch']
  close: () => void
  submit: (action: Retry) => void
}) {
  const modules = moduleNames(t)
  const label = t('Batch ', '批次 ') + batch.number
  if (notice.kind === 'retry') {
    const { action } = notice
    return (
      <Modal title={t('Retry only this task?', '只重试本项？')} close={close}>
        <div className="note">
          {batch.rows[action.line - 1]?.name} · {label} · {modules[action.module]}
          {' · '}
          {t(
            'Other modules remain unchanged. A model fee may apply.',
            '保留其他模块。重试可能产生模型费用。',
          )}
        </div>
        <div className={css.actions}>
          <button data-cancel className={css.secondary} onClick={close}>
            {t('Cancel', '取消')}
          </button>
          <button className={primary} onClick={() => submit(action)}>
            {t('Retry ', '重试 ')}
            {modules[action.module]}
          </button>
        </div>
      </Modal>
    )
  }
  const task = notice.kind === 'task' ? batch.rows[notice.line - 1] : undefined
  const title =
    task?.name ??
    (notice.kind === 'queued' ? t('Batch queued', '批次已排队') : t('Retry submitted', '已提交重试'))
  return (
    <Modal title={title} close={close}>
      {task ? (
        <div className="note">
          {modules[task.calls.at(-1)!.module]} ·{' '}
          {task.state === 'pending'
            ? t('Checking original result. Return later to review.', '正在核对原结果，请稍后查看。')
            : t('Result available. Check this row.', '已有结果，请查看本行。')}
        </div>
      ) : notice.kind === 'retried' ? (
        <div className={`note ${s.success}`}>
          {label} · {modules[notice.module]} · {t('All other results retained.', '已保留其他结果。')}
        </div>
      ) : (
        <div className="note">
          {t(
            'Each name will be checked separately. No species will be published automatically.',
            '逐行核对学名。不会自动发布物种。',
          )}
        </div>
      )}
      <div className={css.actions}>
        <button data-cancel className={css.secondary} onClick={close}>
          {task
            ? t('Back', '返回')
            : notice.kind === 'queued'
              ? t('Back to batches', '返回批次')
              : t('Close', '关闭')}
        </button>
      </div>
    </Modal>
  )
}
