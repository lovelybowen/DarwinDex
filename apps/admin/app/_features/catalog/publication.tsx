import { Modal, primary, type Editing, type Review } from './editing'
import { Manifest } from './manifest'
import type { Translate } from './identity'
import type { usePublication } from './use-publication'
import css from './catalog.module.css'

export function PublicationDialog({
  t,
  reasons,
  editing,
  publication,
  done,
  edit,
}: {
  t: Translate
  reasons: Record<Review['blockers'][number], string>
  editing: Editing
  publication: ReturnType<typeof usePublication>
  done: () => void
  edit: () => void
}) {
  const { stage, publish, check, dismiss } = publication
  const { busy, message } = editing
  if (stage === 'idle' || stage === 'approved' || stage === 'loading') return null
  const ticket = typeof stage === 'object' ? stage : undefined
  const success = ticket?.status === 'published'
  const preview = ticket?.status === 'preview'
  const unknown = stage === 'unknown'
  const close = () => {
    if (busy) return
    if (success || unknown) done()
    else dismiss()
  }
  const title = unknown
    ? t('Check publication', '核对发布结果')
    : preview
      ? t('Confirm publication', '确认发布')
      : success
        ? t('Published', '发布成功')
        : t('Publication blocked', '发布受阻')
  return (
    <Modal key={title} title={title} close={close}>
      {unknown ? (
        <div className="note warn">
          {busy
            ? t('Checking publication…', '正在处理发布请求…')
            : t(
                'The result is unknown. Check the original request before retrying.',
                '结果未知，请先核对原请求。',
              )}
        </div>
      ) : success ? (
        <p role="status">
          {t('Published version ', '已发布版本 ')}
          {ticket.base + 1}
        </p>
      ) : preview ? (
        <>
          <p>
            {t(
              'Approved. Only this species will be published in version ',
              '审核已通过。本次仅发布当前物种，候选版本 ',
            )}
            {ticket.base + 1}
          </p>
          <div className="note">
            {t(
              'Changes appear on the next Dex visit or refresh. Existing cards keep their rarity and XP.',
              '玩家下次进入或刷新图鉴时生效。已有卡片保留原稀有度与经验值。',
            )}
          </div>
        </>
      ) : (
        <p role="alert">
          {stage === 'stale' || ticket?.blockers.some((b) => b.reason === 'review')
            ? t(
                'Draft or approval changed. Reopen the draft to verify.',
                '草稿或审核状态已变化，请重新打开草稿核对。',
              )
            : ticket?.blockers.some((b) => b.reason === 'base')
              ? t(
                  'The live version changed. Check the changes again.',
                  '线上版本已变化，请重新核对发布内容。',
                )
              : t('Not published. Check the draft and retry.', '未发布，请核对草稿后重试。')}
        </p>
      )}
      {ticket && (preview || success) && <Manifest record={ticket} t={t} />}
      {ticket?.blockers.map(({ reason, id }) =>
        reason === 'base' || reason === 'review' ? null : (
          <p role="alert" key={id + reason}>
            {reasons[reason]}
          </p>
        ),
      )}
      {message}
      <div className={css.actions}>
        <button data-cancel disabled={busy} className={css.secondary} onClick={close}>
          {success || unknown ? t('Back to list', '返回列表') : t('Cancel', '取消')}
        </button>
        {unknown ? (
          <button disabled={busy} className={primary} onClick={check}>
            {t('Check request', '核对原请求')}
          </button>
        ) : preview ? (
          <button disabled={busy} className={primary} onClick={() => publish(ticket)}>
            {t('Confirm publication', '确认发布')}
          </button>
        ) : (
          !success && (
            <button className={primary} onClick={edit}>
              {t('Edit draft', '编辑草稿')}
            </button>
          )
        )}
      </div>
    </Modal>
  )
}
