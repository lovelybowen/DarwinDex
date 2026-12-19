import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { Modal } from '../../_ui/modal'
import ui from '../../_ui/workspace.module.css'
import css from './feedback.module.css'

export type Translate = (en: string, zh: string) => string
type Item = components['schemas']['FeedbackItem']
type Props = { t: Translate; item: Item }

export function stamp(time: string, year = false) {
  const date = new Date(time)
  const day = date.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
  })
  return day + ' · ' + date.toISOString().slice(11, 16)
}

function Card({ item, t }: Props) {
  if (!item.card) return null
  return (
    <div className={css.line}>
      {t('Related card', '关联卡片')}
      {item.card === 'deleted' ? (
        <span className={css.tag}>{t('Deleted', '已删除')}</span>
      ) : (
        <span className={css.card}>{item.card}</span>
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

export function Details({ item, t, openExpired }: Props & { openExpired: () => void }) {
  const [preview, setPreview] = useState<{ id: string; nonce: string }>()
  const index = item.attachments.findIndex((a) => a.id === preview?.id)
  const total = item.attachments.length
  const src = (id: string) =>
    process.env.NEXT_PUBLIC_API_URL + '/v1/admin/feedback/' + item.id + '/attachments/' + id
  const title = (n: number) => t('Attachment ' + n + ' of ' + total, '附件 ' + n + ' / ' + total)
  return (
    <div className={css.details}>
      <section>
        <h2>{t('Feedback details', '反馈详情')}</h2>
        <div className={css.person}>
          <span aria-hidden>{Array.from(item.nickname)[0]}</span>
          <div>
            <b>{item.nickname}</b>
            <small>
              {item.playerId} · {item.email}
            </small>
          </div>
        </div>
        <div className={css.line}>
          {t('Submitted', '提交时间')}
          <b>{stamp(item.createdAt)} UTC</b>
        </div>
        <Card item={item} t={t} />
        <p className={css.message}>{item.message}</p>
        {total > 0 && (
          <>
            <h2>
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
            <button className={css.expired} onClick={openExpired}>
              {t('Attachments expired', '附件已过期')}
            </button>
          ))}
      </section>
      <div className="note">
        {t('Only images chosen by the player are included.', '只显示玩家选择的图片。')}
      </div>
      {preview && index >= 0 && (
        <Modal title={title(index + 1)} close={() => setPreview(undefined)}>
          <small>
            {item.nickname} · {item.playerId} · {stamp(item.createdAt)} UTC
          </small>
          <Attachment src={src(preview.id) + '?preview=' + preview.nonce} alt={title(index + 1)} t={t} />
          <div className={css.close}>
            <button data-cancel onClick={() => setPreview(undefined)}>
              {t('Close', '关闭')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

export function Expired({ item, t, back }: Props & { back: () => void }) {
  return (
    <>
      <div className="row">
        <div>
          <h1>{t('Feedback details', '反馈详情')}</h1>
          <p>
            {t('Submitted ', '提交时间 ')}
            {stamp(item.createdAt, true)} UTC
          </p>
        </div>
        <button className={ui.secondary} onClick={back}>
          {t('Back to feedback', '返回反馈')}
        </button>
      </div>
      <div className={ui.columns}>
        <section className={css.history}>
          <h2>{item.card ? t('Card feedback', '卡片反馈') : t('Profile feedback', '个人资料反馈')}</h2>
          <div className={css.line}>
            {t('From', '玩家')}
            <b>
              {item.nickname} · {item.playerId}
            </b>
          </div>
          <Card item={item} t={t} />
          <div className={css.text}>
            <h3>{t('Message', '反馈')}</h3>
            {item.message}
          </div>
          {item.card === 'deleted' && (
            <div className="note">
              {t(
                'The related card was deleted. Its original photo is unavailable.',
                '关联卡片已删除，原照不可用。',
              )}
            </div>
          )}
        </section>
        <section className={css.history}>
          <h2>{t('Attachments', '附件')}</h2>
          <div className="note warn">
            {t(
              'Attachments (' +
                item.attachmentCount +
                ') expired after 90 days. No preview is available.',
              item.attachmentCount + ' 张附件已满 90 天，无法预览。',
            )}
          </div>
          <small>
            {t(
              'Feedback text has a separate 365-day retention period. Account deletion takes precedence.',
              '反馈信息保留 365 天。账号删除后不可查看。',
            )}
          </small>
        </section>
      </div>
    </>
  )
}
