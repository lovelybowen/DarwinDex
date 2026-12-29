import { CirclePause, CirclePlay } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { Modal, type Editing } from './editing'
import type { Translate } from './identity'
import type { useAvailability } from './use-publication'
import css from './catalog.module.css'

type Controls = ReturnType<typeof useAvailability>
export function AvailabilityAction({
  controls,
  t,
  editing,
}: {
  controls: Controls
  t: Translate
  editing: Editing
}) {
  const { confirmation, dismiss, change, error, refresh } = controls
  const busy = editing.busy
  const feedback = error && (
    <p role="alert">
      {t('Unable to verify collection status.', '无法核实收集状态。')}{' '}
      <button onClick={refresh}>{t('Retry', '重试')}</button>
    </p>
  )
  if (!confirmation) return feedback || null
  const actions = (label: string, submit: () => void, resume = false) => (
    <>
      {editing.message ?? feedback}
      <div className={css.actions}>
        <Button data-cancel variant="outline" disabled={busy} onClick={dismiss}>
          {t('Cancel', '取消')}
        </Button>
        <Button variant={resume ? 'default' : 'danger'} disabled={busy} onClick={submit}>
          {label}
        </Button>
      </div>
    </>
  )

  const { species, requestId } = confirmation
  const { paused, en, zh } = species
  const title = paused
    ? t('Resume ' + en + '?', '恢复收集' + zh + '？')
    : t('Pause ' + en + '?', '暂停收集' + zh + '？')
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) dismiss()
      }}
    >
      <div className="flex items-center gap-3 rounded-xl border p-4">
        {paused ? <CirclePlay className="text-success" /> : <CirclePause className="text-destructive" />}
        <div>
          <b>{t(en, zh)}</b>
          <small className="block">{t(zh, en)}</small>
        </div>
      </div>
      <div className={paused ? 'note' : 'note warn'}>
        {paused
          ? t(
              'New collections resume immediately with the same species ID. Earlier scans receive no cards. First discovery rewards are not repeated.',
              '立即恢复收集，沿用原物种编号。历史扫描不补卡，首次发现奖励不重复发放。',
            )
          : t(
              'New collections stop immediately. Existing cards stay. Pending cards can still be saved manually or automatically. Scans that match this species before a card is created receive a credit.',
              '立即暂停收集。已有卡片保留，待收藏卡仍可手动或自动入鉴。成卡前识别为该物种的扫描返还一次。',
            )}
      </div>
      {actions(
        paused ? t('Resume collection', '恢复收集') : t('Pause collection', '暂停收集'),
        () => change(species, requestId, editing),
        paused,
      )}
    </Modal>
  )
}
