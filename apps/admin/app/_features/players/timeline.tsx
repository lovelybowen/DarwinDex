import { DialogFooter } from '../../_ui/base/dialog'
import { Button } from '../../_ui/base/button'
import type { components } from '@darwindex/contracts/admin'
import { stamp } from '../../_lib/stamp'
import { Modal } from '../../_ui/modal'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'

type Player = components['schemas']['AdminPlayer']
type Scan = Player['items'][number]
type Translate = WorkspaceProps['t']
export function outcome(t: Translate, kind: Scan['outcome']) {
  return {
    manual: t('Manual', '手动入鉴'),
    automatic: t('Automatic', '自动入鉴'),
    pending: t('Pending', '待收藏'),
    discarded: t('Discarded', '已丢弃'),
    deleted: t('Deleted', '已删卡'),
    processing: t('Processing', '处理中'),
    no_card: t('No card', '未成卡'),
  }[kind]
}
export function scanTime(at: string) {
  return stamp(at, true) + ':' + new Date(at).toISOString().slice(17, 19)
}

export function Timeline({
  t,
  item,
  close,
  inspect,
}: {
  t: Translate
  item: Omit<Scan, 'xp'>
  close: () => void
  inspect: (id: string) => void
}) {
  return (
    <Modal title={t('Source scan', '关联扫描')} close={close}>
      <code className="rounded-lg bg-muted p-3 text-xs">{item.scanId}</code>
      <section>
        <h2>{t('Timeline · UTC', '时间线 · UTC')}</h2>
        <div className={ui.lines}>
          <div>
            {t('Received', '已接收')}
            <b>{scanTime(item.receivedAt)}</b>
          </div>
          {item.readyAt && (
            <div>
              {t('Card ready', '成卡')}
              <b>{scanTime(item.readyAt)}</b>
            </div>
          )}
          {item.savedAt && (
            <div>
              {t('Saved', '入鉴')}
              <b>{scanTime(item.savedAt)}</b>
            </div>
          )}
        </div>
      </section>
      <section>
        <h2>{t('Collection', '收藏')}</h2>
        {(item.name || item.cardId) && (
          <div className="note">
            {item.name && t(item.name.en, item.name.zh)}
            {item.name && item.cardId && ' · '}
            {item.cardId}
          </div>
        )}
        {outcome(t, item.outcome)}
      </section>
      <DialogFooter>
        <Button data-cancel variant="outline" onClick={close}>
          {t('Back', '返回')}
        </Button>
        <Button onClick={() => inspect(item.scanId)}>{t('Inspect scan', '扫描详情')}</Button>
      </DialogFooter>
    </Modal>
  )
}
