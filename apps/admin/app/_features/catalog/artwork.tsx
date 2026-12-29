import { Input } from '../../_ui/base/input'
import { Button } from '../../_ui/base/button'
import { ActionBar } from '../../_ui/action-bar'
import { useState } from 'react'
import type { Species, Translate } from './identity'
import { Modal, type Editing, type Draw } from './editing'
import { confirmDiscard, useLeaveGuard } from '../../_lib/leave-guard'
import styles from './artwork.module.css'
import { InfoIcon } from './finders'
import ui from './species.module.css'
import css from './catalog.module.css'

export type AssetProps = {
  readOnly?: boolean
  t: Translate
  record: Species
  editing: Editing
  name: string
  back: () => void
}
export function Picture({ value, size, label }: { value?: string; size: number; label: string }) {
  return value ? (
    <img
      className={css.art}
      width={size}
      height={size}
      alt={label}
      src={'data:image/png;base64,' + value}
    />
  ) : null
}

async function encode(file: File) {
  if (file.size > 512 * 1024 || !file.size) throw Error()
  const bytes = new Uint8Array(await file.arrayBuffer())
  let data = ''
  for (const byte of bytes) data += String.fromCharCode(byte)
  return btoa(data)
}

export function Artwork({
  t,
  record,
  editing,
  back,
  openSources,
  readOnly,
}: AssetProps & { openSources: () => void }) {
  const { busy, updateAssets, message } = editing
  const { candidate, selected, history, version, status } = editing.assets!
  const id = record.speciesId
  const [modal, setModal] = useState<'upload' | 'draw' | 'replace' | 'requested' | 'history'>()
  const [request, setRequest] = useState<Draw>()
  const [files, setFiles] = useState<{ silhouette?: File }>({})
  const [invalid, setInvalid] = useState(false)
  const missing = selected && !selected.silhouette
  const [creditEdit, setCreditEdit] = useState<{ image: string; value: string }>()
  const edited = creditEdit && creditEdit.image === candidate?.silhouette ? creditEdit.value : undefined
  const rights = edited ?? candidate?.rights ?? ''
  const pending = !!((edited !== undefined && edited !== (candidate?.rights ?? '')) || files.silhouette)
  useLeaveGuard(pending, t)
  const close = () => {
    if (!busy) {
      setModal(undefined)
      setInvalid(false)
      setFiles({})
    }
  }
  const cancelModal = () => {
    if (modal === 'upload' && files.silhouette && !confirmDiscard(t)) return
    close()
  }
  const draw = () => {
    setRequest({ action: 'draw', version, requestId: crypto.randomUUID() })
    setModal('draw')
  }
  const [currentVersion, setCurrentVersion] = useState<number>()
  const reviewing = !!candidate && (!selected || currentVersion !== version)
  const shown = reviewing ? candidate : selected
  const drawing = history.some((job) => job.status === 'drawing')
  const complete = !!shown?.silhouette
  const canUse = reviewing && complete && !missing && rights.trim()
  const current = t('Current artwork', '当前素材')
  const proposed = t('Candidate', '候选素材')
  const upload = t('Upload artwork', '上传剪影')
  const adopt = t('Adopt artwork', '采用剪影')
  const cancel = t('Cancel', '取消')
  const log = t('Drawing history', '绘图记录')
  const silhouette = t('Silhouette', '剪影')
  const credit = t('Credit and usage rights', '署名与使用权')
  const states = {
    drawing: t('Drawing', '绘图中'),
    ready: t('Completed', '已完成'),
    budget: t('Budget unavailable', '预算不足'),
    failed: t('Drawing failed', '绘图失败'),
    superseded: t('Superseded', '版本已更新'),
  }
  const latest = history[0]?.status
  const refresh = () => updateAssets(id)
  const preview = (value: string | undefined, label: string) => (
    <figure>
      {value ? (
        <Picture value={value} size={256} label={label} />
      ) : (
        <div className={styles.placeholder}>{drawing ? states.drawing : t('No image', '暂无图片')}</div>
      )}
      <figcaption>{label}</figcaption>
    </figure>
  )
  const failure = t(
    'Use a transparent PNG up to 512 KiB. Only the outline is saved.',
    '请使用不超过 512 KiB 的透明底 PNG，仅保存动物轮廓。',
  )
  async function submit() {
    try {
      if (!files.silhouette) return
      const silhouette = await encode(files.silhouette)
      updateAssets(id, { action: 'upload', version, silhouette }, close)
    } catch {
      setInvalid(true)
    }
  }
  return (
    <>
      <fieldset disabled={busy} className={styles.workspace}>
        {missing && (
          <p role="alert">
            {t(
              'Current artwork unavailable. Refresh before replacing files.',
              '无法读取当前素材，请刷新后再替换。',
            )}
          </p>
        )}
        {status === 'conflict' && (
          <p role="alert">
            {t('Artwork changed. Review the latest selection.', '素材已变更，请核对最新选择。')}
          </p>
        )}
        <div className={styles.panels}>
          <section>
            <div className={ui.bar}>
              <div className={styles.heading}>
                <h2>{t('Artwork preview', '剪影预览')}</h2>
                {reviewing ? (
                  <span className={css.paused}>{t('Candidate', '候选剪影')}</span>
                ) : (
                  selected && <span className={css.published}>{t('Adopted', '已采用')}</span>
                )}
              </div>
              {candidate && selected && (
                <div className={ui.languages} role="group" aria-label={t('Compare artwork', '素材对比')}>
                  <button
                    type="button"
                    aria-pressed={!reviewing}
                    onClick={() => setCurrentVersion(version)}
                  >
                    {current}
                  </button>
                  <button
                    type="button"
                    aria-pressed={reviewing}
                    onClick={() => setCurrentVersion(undefined)}
                  >
                    {proposed}
                  </button>
                </div>
              )}
            </div>
            <div className={styles.pair}>{preview(shown?.silhouette, silhouette)}</div>
          </section>
          {(complete || shown) && (
            <section className={styles.inspection}>
              {complete && (
                <div className={styles.small}>
                  <div className={styles.hint}>
                    <h2>{t('Small sizes', '小尺寸剪影')}</h2>
                    <div className={ui.entryTip}>
                      <InfoIcon />
                      {t(
                        'Check the outline at the smallest size.',
                        '核对最小尺寸下的耳朵、姿态和尾巴。',
                      )}
                    </div>
                  </div>
                  <div className={styles.sizes}>
                    {[112, 48, 24].map((size) => (
                      <figure key={size}>
                        <Picture value={shown?.silhouette} size={size} label={silhouette + ' ' + size} />
                        <figcaption>{size} px</figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              )}
              {shown && (
                <div className={styles.credit}>
                  {reviewing && complete && !readOnly ? (
                    <label>
                      {credit}
                      <Input
                        type="text"
                        maxLength={500}
                        value={rights}
                        onChange={(e) =>
                          setCreditEdit({ image: shown.silhouette!, value: e.target.value })
                        }
                      />
                    </label>
                  ) : (
                    <p>
                      {credit} · {shown.rights || t('No credit recorded', '暂无署名信息')}
                    </p>
                  )}
                  <Button type="button" variant="outline" onClick={openSources}>
                    {t('Review source records', '查看出处记录')}
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
        {modal && (modal === 'history' || !readOnly) && (
          <Modal
            key={modal}
            close={cancelModal}
            title={
              {
                upload,
                history: log,
                draw: t('Request artwork?', '确认发起绘图？'),
                replace: selected
                  ? t('Replace selected artwork?', '确认替换当前素材？')
                  : t('Adopt this artwork?', '确认采用剪影？'),
                requested: latest ? states[latest] : t('Artwork requested', '已提交绘图请求'),
              }[modal]
            }
          >
            {modal === 'history' && (
              <>
                <small>
                  {history.length
                    ? t('Up to 5 recent tasks', '最多显示最近 5 条绘图任务')
                    : t('No drawing tasks yet', '暂无绘图记录')}
                </small>
                <div className={css.lines}>
                  {history.map((job) => (
                    <div key={job.id}>
                      {t('Task', '任务')} {job.id.slice(0, 8)}
                      <b>{states[job.status]}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
            {modal === 'upload' && (
              <>
                <label className={css.file}>
                  {t('Transparent PNG · silhouette or cutout', '透明底 PNG 剪影或动物抠图')}
                  <input
                    type="file"
                    accept="image/png"
                    onChange={(e) => {
                      setFiles({ silhouette: e.target.files?.[0] })
                      setInvalid(false)
                    }}
                  />
                </label>
                <div className="note">{failure}</div>
                {status === 'conflict' && (
                  <div role="alert" className={css.actions}>
                    {t('Review the latest files before resubmitting.', '请核对最新图片后重新提交。')}
                    <Picture label={proposed} value={shown?.silhouette} size={48} />
                  </div>
                )}
                {invalid && <p role="alert">{failure}</p>}
              </>
            )}
            {modal === 'draw' && (
              <div className="note warn">
                {t(
                  'Generate a silhouette for this species only. This is billed separately from the field guide. The current selection is preserved.',
                  '只为本物种绘制剪影。绘图单独计费，保留已选素材。',
                )}
              </div>
            )}
            {modal === 'requested' && (
              <div className="note">
                {latest === 'failed'
                  ? t('Try drawing again or upload files.', '请重新绘图或上传剪影。')
                  : latest === 'superseded'
                    ? t('Review the latest artwork.', '请核对最新素材。')
                    : latest === 'ready'
                      ? t('Silhouette ready to use.', '剪影已生成，可直接采用。')
                      : t('Check drawing history for progress.', '请在绘图记录中查看进度。')}
              </div>
            )}
            {modal === 'replace' && (
              <div className="note warn">
                {selected &&
                  t('The current selection is kept until you confirm. ', '确认替换前保留当前选择。')}
                {t(
                  'Only draft artwork changes. Published artwork stays live until approval and publication.',
                  '仅更新草稿素材。已发布的素材在审核发布前保持不变。',
                )}
              </div>
            )}
            {message}
            {status === 'budget' && (
              <p role="alert">{t('Drawing budget unavailable.', '绘图预算不足。')}</p>
            )}
            <div className={css.actions}>
              <Button data-cancel variant="outline" onClick={cancelModal}>
                {modal === 'replace'
                  ? t('Keep current', '保留当前选择')
                  : modal === 'requested' || modal === 'history'
                    ? t('Close', '关闭')
                    : cancel}
              </Button>
              {modal === 'history' && (
                <Button variant="outline" onClick={refresh}>
                  {t('Refresh', '刷新')}
                </Button>
              )}
              {modal === 'upload' && (
                <Button
                  disabled={!files.silhouette}
                  title={
                    !files.silhouette ? t('Choose at least one image.', '请先选择图片。') : undefined
                  }
                  onClick={submit}
                >
                  {upload}
                </Button>
              )}
              {modal === 'draw' && (
                <Button
                  onClick={() =>
                    updateAssets(
                      id,
                      request,
                      () => {
                        setModal('requested')
                      },
                      close,
                    )
                  }
                >
                  {t('Start drawing', '开始绘图')}
                </Button>
              )}
              {modal === 'replace' && (
                <Button
                  variant={selected ? 'danger' : 'default'}
                  disabled={!canUse}
                  onClick={() =>
                    updateAssets(
                      id,
                      {
                        action: 'select',
                        version,
                        rights,
                      },
                      () => {
                        setCreditEdit(undefined)
                        close()
                      },
                      close,
                    )
                  }
                >
                  {selected
                    ? t('Replace draft files', '替换草稿素材')
                    : t('Confirm adoption', '确认采用')}
                </Button>
              )}
            </div>
          </Modal>
        )}
      </fieldset>
      <ActionBar className={ui.footer}>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            setModal('history')
            refresh()
          }}
        >
          {log}
        </Button>
        {!modal && (message ?? (drawing && <small role="status">{states.drawing}</small>))}
        <div className={ui.buttons}>
          {readOnly && (
            <Button variant="outline" disabled={busy} onClick={back}>
              {t('Back to list', '返回列表')}
            </Button>
          )}
          {!readOnly && (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setModal('upload')}>
                {upload}
              </Button>
              <Button
                variant="outline"
                disabled={busy || drawing}
                title={
                  drawing
                    ? t('A drawing is already in progress.', '正在绘图，请等待当前任务完成。')
                    : undefined
                }
                onClick={draw}
              >
                {t('AI drawing', '生成剪影')}
              </Button>
              {reviewing && (
                <Button
                  disabled={busy || !canUse}
                  title={
                    !complete
                      ? t('Silhouette unavailable', '剪影不可用')
                      : !rights.trim()
                        ? t('Enter credit and usage rights.', '请填写署名与使用权。')
                        : undefined
                  }
                  onClick={() => setModal('replace')}
                >
                  {adopt}
                </Button>
              )}
            </>
          )}
        </div>
      </ActionBar>
    </>
  )
}
