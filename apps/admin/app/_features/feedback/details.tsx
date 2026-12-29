import { Paperclip, MessageSquare, UserRound } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { utcStamp } from '../../_lib/stamp'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { Modal } from '../../_ui/modal'
import css from './feedback.module.css'

type Translate = (en: string, zh: string) => string
type Item = components['schemas']['FeedbackItem']
type Props = { t: Translate; item: Item }

function Card({ item, t }: Props) {
  if (!item.card) return null
  return (
    <div className={css.line}>
      {t('Related card', '关联卡片')}
      {item.card === 'deleted' ? (
        <span className={css.tag}>{t('Deleted', '已删除')}</span>
      ) : (
        <code>{item.card}</code>
      )}
    </div>
  )
}

function Attachment({ src, alt, t }: { src: string; alt: string; t: Translate }) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <span role="alert">{t('Image unavailable.', '图片不可用。')}</span>
  ) : (
    <img crossOrigin="use-credentials" src={src} alt={alt} onError={() => setFailed(true)} />
  )
}

export function Details({ item, t }: Props) {
  const [preview, setPreview] = useState<{ id: string; nonce: string }>()
  const index = item.attachments.findIndex((a) => a.id === preview?.id)
  const total = item.attachments.length
  const src = (id: string) =>
    process.env.NEXT_PUBLIC_API_URL + '/v1/admin/feedback/' + item.id + '/attachments/' + id
  const title = (n: number) => t('Attachment ' + n + ' of ' + total, '附件 ' + n + ' / ' + total)
  return (
    <div className={css.details}>
      <section>
        <div className="row">
          <h2 className="flex items-center gap-2">
            <MessageSquare size={18} />
            {t('Feedback details', '反馈详情')}
          </h2>
        </div>
        <div className={css.message}>{item.message}</div>
        {total > 0 && (
          <>
            <h2 className="flex items-center gap-2">
              <Paperclip size={18} />
              {t('Attachments', '附件')} · {total}
            </h2>
            <div className={css.images}>
              {item.attachments.map(({ id }, i) => (
                <button
                  key={id}
                  aria-label={title(i + 1)}
                  onClick={() => setPreview({ id, nonce: crypto.randomUUID() })}
                >
                  <Attachment src={src(id)} alt={title(i + 1)} t={t} />
                  <span aria-hidden>{i + 1}</span>
                </button>
              ))}
            </div>
            <small>{t('Select an attachment to enlarge.', '选择附件放大查看。')}</small>
          </>
        )}
        {item.attachmentCount > total &&
          (total ? (
            <small>{t('Some attachments expired.', '部分附件已过期。')}</small>
          ) : (
            <div className="note warn">
              {t(
                'Attachments (' +
                  item.attachmentCount +
                  ') expired after 90 days. No preview is available.',
                item.attachmentCount + ' 张附件已满 90 天，无法预览。',
              )}
              <small>
                {t(
                  'Feedback text has a separate 365-day retention period. Account deletion takes precedence.',
                  '反馈信息保留 365 天。账号删除后不可查看。',
                )}
              </small>
            </div>
          ))}
      </section>
      <section>
        <div className={css.person}>
          <span aria-hidden>
            <UserRound size={20} />
          </span>
          <div>
            <b>{item.nickname}</b>
            <small>{item.email}</small>
          </div>
        </div>
        <div className={css.line}>
          {t('Player ID', '玩家编号')}
          <code>{item.playerId}</code>
        </div>
        <div className={css.line}>
          {t('Feedback ID', '反馈编号')}
          <code>{item.id}</code>
        </div>
        <Card item={item} t={t} />
      </section>
      {preview && index >= 0 && (
        <Modal className={css.preview} title={title(index + 1)} close={() => setPreview(undefined)}>
          <small>
            {item.nickname} · {item.playerId} · {utcStamp(item.createdAt)} UTC
          </small>
          <Attachment src={src(preview.id) + '?preview=' + preview.nonce} alt={title(index + 1)} t={t} />
          <div className={css.close}>
            <Button variant="ghost" data-cancel onClick={() => setPreview(undefined)}>
              {t('Close', '关闭')}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
