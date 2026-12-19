import { Modal, primary } from './editing'
import type { Translate } from './identity'
import { Manifest } from './manifest'
import type { usePublication } from './use-publication'
import css from './catalog.module.css'
import s from './publication.module.css'

type Controls = ReturnType<typeof usePublication>
type Props = Pick<Controls, 'busy' | 'dismiss' | 'change' | 'publish'> & {
  confirmation: NonNullable<Controls['confirmation']>
  t: Translate
  feedback: React.ReactNode
}

export function CatalogConfirmation({
  confirmation,
  t,
  feedback,
  busy,
  dismiss,
  change,
  publish,
}: Props) {
  const actions = (label: string, submit: () => void, resume = false) => (
    <>
      {feedback}
      <div className={css.actions}>
        <button data-cancel className={s.cancel} disabled={busy} onClick={dismiss}>
          {t('Cancel', '取消')}
        </button>
        <button
          className={resume ? primary : css.replace + ' ' + s.confirmDanger}
          disabled={busy}
          onClick={submit}
        >
          {label}
        </button>
      </div>
    </>
  )
  if (confirmation.kind === 'availability') {
    const { species, requestId } = confirmation
    const { paused, en, zh } = species
    const title = paused
      ? t('Resume ' + en + '?', '恢复收集' + zh + '？')
      : t('Pause ' + en + '?', '暂停收集' + zh + '？')
    return (
      <Modal title={title} close={dismiss}>
        <div className={paused ? 'note' : 'note warn'}>
          {species.id} ·{' '}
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
          () => change(species, requestId),
          paused,
        )}
      </Modal>
    )
  }
  const { record } = confirmation
  return (
    <Modal
      title={t('Roll back to version ' + record.target + '?', '回滚到版本 ' + record.target + '？')}
      close={dismiss}
    >
      <div>
        {t('Change from live version ', '对比当前版本 ')}
        {record.base}
        <Manifest t={t} record={record} />
        <small>
          {t('Both versions and every previous action stay in history.', '保留两个版本与全部历史操作。')}
        </small>
      </div>
      <div className="note warn">
        {t(
          'The next Dex visit or refresh shows this version. Pauses remain in effect. Saved and pending cards keep their rarity. Scans blocked by a withdrawal receive a credit. Earlier scans receive no cards.',
          '下次进入或刷新图鉴生效。独立暂停继续生效，已有卡和待收藏卡保留取得档。因撤下未成卡返还一次，历史扫描不补卡。',
        )}
      </div>
      {actions(t('Roll back', '回滚'), () => publish(record))}
    </Modal>
  )
}
