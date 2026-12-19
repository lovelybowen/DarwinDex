import { useState } from 'react'
import type { Species, Translate } from './identity'
import { Modal, primary, type Editing, type Draw } from './editing'
import css from './catalog.module.css'

export type AssetProps = {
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
  name,
  back,
  openSources,
}: AssetProps & { openSources: () => void }) {
  const { busy, updateAssets, message } = editing
  const { candidate, selected, history, version, status } = editing.assets!
  const id = record.speciesId
  const [modal, setModal] = useState<'upload' | 'draw' | 'replace' | 'requested'>()
  const [request, setRequest] = useState<Draw>()
  const [files, setFiles] = useState<{ illustration?: File; silhouette?: File }>({})
  const [invalid, setInvalid] = useState(false)
  const [approval, setApproval] = useState<{ version: number; checks: number[] }>()
  const checks = approval?.version === version ? approval.checks : []
  const missing = selected && (!selected.illustration || !selected.silhouette)
  const [rights, setRights] = useState('')
  const close = () => {
    if (!busy) {
      setModal(undefined)
      setInvalid(false)
      setFiles({})
    }
  }
  const draw = () => {
    setRequest({ action: 'draw', version, requestId: crypto.randomUUID() })
    setModal('draw')
  }
  const labels = [
    t('Original artwork and usage rights verified', '已核对原创性和使用权'),
    t('Recognizable at small sizes', '小尺寸剪影清晰可辨'),
    t('Matches the approved species', '与核准物种一致'),
  ]
  const canUse =
    !missing &&
    candidate?.illustration &&
    candidate.silhouette &&
    checks.length === labels.length &&
    rights.trim()
  const current = t('Current selection', '当前选择')
  const proposed = t('Candidate', '候选素材')
  const shown = candidate ?? selected
  const upload = t('Upload files', '上传文件')
  const cancel = t('Cancel', '取消')
  const start = t('Review a new request', '核对新绘图请求')
  const failure = t('Use square PNG files up to 512 KiB.', '请使用不超过 512 KiB 的正方形 PNG 图片。')
  async function submit() {
    try {
      const illustration = files.illustration && (await encode(files.illustration))
      const silhouette = files.silhouette && (await encode(files.silhouette))
      updateAssets(id, { action: 'upload', version, illustration, silhouette }, close)
    } catch {
      setInvalid(true)
    }
  }
  return (
    <fieldset disabled={busy} className={css.stack}>
      <div className="row">
        <div>
          <h1>{t('Artwork review', '素材审核')}</h1>
          <small>
            {name} · {id} · {t('Draft artwork', '草稿素材')} {version}
          </small>
        </div>
        <div className={css.actions}>
          <button className={css.secondary} onClick={back}>
            {t('Back', '返回')}
          </button>
          <button className={css.secondary} onClick={() => setModal('upload')}>
            {upload}
          </button>
          <button
            className={canUse ? primary : css.secondary}
            disabled={!canUse}
            onClick={() => setModal('replace')}
          >
            {t('Use selected files', '使用所选素材')}
          </button>
        </div>
      </div>
      {!modal && message}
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
      <div className={css.columns}>
        <div className={css.stack}>
          <section>
            <h2>{t('Standard illustration', '标准图')}</h2>
            <div className={css.actions}>
              {shown?.illustration ? (
                <Picture value={shown.illustration} size={214} label={candidate ? proposed : current} />
              ) : (
                <small>{t('No illustration yet', '暂无标准图')}</small>
              )}
              <div>
                {candidate ? proposed : selected ? current : null}
                <small>{t('Pixel art · Square', '像素画 · 正方形')}</small>
                {candidate && <span className={css.paused}>{t('Review required', '待审核')}</span>}
              </div>
            </div>
            {selected && (
              <div className={css.actions}>
                {candidate && (
                  <>
                    <Picture value={selected.illustration} size={90} label={current} />
                    <Picture value={selected.silhouette} size={48} label={current} />
                  </>
                )}
                <small>
                  {current} · {selected.rights}
                </small>
              </div>
            )}
            <div className="note">
              {t(
                'An existing selection remains until you explicitly replace it.',
                '确认替换前保留当前选择。',
              )}
            </div>
          </section>
          <section>
            <h2>{t('Independent drawing', '独立绘图')}</h2>
            <div className={css.lines}>
              {history.map((job) => (
                <div key={job.id}>
                  {t('Task', '任务')} {job.id.slice(0, 8)}
                  <b>
                    {
                      {
                        drawing: t('Drawing', '绘图中'),
                        ready: t('Completed', '已完成'),
                        budget: t('Budget unavailable', '预算不足'),
                        failed: t('Failed', '失败'),
                        superseded: t('Superseded', '版本已更新'),
                      }[job.status]
                    }
                  </b>
                </div>
              ))}
            </div>
            <div className={css.actions}>
              <button onClick={draw}>{start}</button>
              {(!!history.length || !!selected || !!candidate) && (
                <button onClick={() => updateAssets(id)}>{t('Refresh', '刷新')}</button>
              )}
            </div>
          </section>
        </div>
        <div className={css.stack}>
          <section>
            <h2>{t('Silhouette · Small sizes', '剪影 · 小尺寸')}</h2>
            <div className={css.sizes}>
              {shown?.silhouette
                ? [112, 48, 24].map((size) => (
                    <div key={size}>
                      <Picture
                        value={shown.silhouette}
                        size={size}
                        label={t('Silhouette', '剪影') + ' ' + size}
                      />
                      <small>{size} px</small>
                    </div>
                  ))
                : t('No silhouette yet', '暂无剪影')}
            </div>
            <small>
              {t(
                'Check ears, pose and tail at the smallest size.',
                '核对最小尺寸下的耳朵、姿态和尾巴。',
              )}
            </small>
          </section>
          <section>
            <h2>{t('Approval checks', '审核事项')}</h2>
            <div>
              {labels.map((label, i) => (
                <label key={i} className={css.plainToggle}>
                  <input
                    type="checkbox"
                    disabled={!candidate}
                    checked={checks.includes(i)}
                    onChange={(e) =>
                      setApproval({
                        version,
                        checks: e.target.checked ? [...checks, i] : checks.filter((x) => x !== i),
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <label>
              {t('Credit and usage rights', '署名与使用权')}
              <input
                maxLength={500}
                disabled={!candidate}
                value={rights}
                onChange={(e) => setRights(e.target.value)}
              />
            </label>
            <div>
              <button onClick={openSources}>{t('Review source records', '查看出处记录')}</button>
            </div>
          </section>
        </div>
      </div>
      {modal && (
        <Modal
          key={modal}
          close={close}
          title={
            {
              upload: t('Prepare artwork separately', '独立制作素材'),
              draw: t('Request artwork?', '确认发起绘图？'),
              replace: t('Replace selected artwork?', '确认替换当前素材？'),
              requested: t('Artwork requested', '已提交绘图请求'),
            }[modal]
          }
        >
          {modal === 'upload' && (
            <>
              {(['illustration', 'silhouette'] as const).map((key) => (
                <label key={key} className={css.file}>
                  {key === 'illustration'
                    ? t('Standard pixel illustration', '标准像素图')
                    : t('Silhouette', '剪影')}
                  <input
                    type="file"
                    accept="image/png"
                    onChange={(e) => {
                      setFiles({ ...files, [key]: e.target.files?.[0] })
                      setInvalid(false)
                    }}
                  />
                </label>
              ))}
              <div className="note">
                {failure}{' '}
                {t(
                  'Check rights and the small silhouette before publishing. Drawing may incur charges.',
                  '发布前请核对授权与小尺寸剪影。绘图可能产生费用。',
                )}
              </div>
              {status === 'conflict' && (
                <div role="alert" className={css.actions}>
                  {t('Review the latest files before resubmitting.', '请核对最新图片后重新提交。')}
                  <Picture label={proposed} value={shown?.illustration} size={64} />
                  <Picture label={proposed} value={shown?.silhouette} size={48} />
                </div>
              )}
              {invalid && <p role="alert">{failure}</p>}
            </>
          )}
          {modal === 'draw' && (
            <div className="note warn">
              {t(
                'Generate a standard illustration and silhouette for this species only. This is billed separately from the field guide. No existing artwork will be overwritten.',
                '只为本物种绘制标准图和剪影。绘图单独计费，保留已选素材。',
              )}
            </div>
          )}
          {modal === 'requested' && (
            <div className="note">
              {t(
                'Review the artwork separately when ready. Your text and scores stay unchanged.',
                '请单独审核绘图结果。资料和数值保持不变。',
              )}
            </div>
          )}
          {modal === 'replace' && (
            <div className="note warn">
              {t(
                'The candidate replaces draft files only. Published artwork stays live until approval and publication.',
                '仅替换草稿素材。已发布的素材在审核发布前保持不变。',
              )}
            </div>
          )}
          {message}
          {status === 'budget' && (
            <p role="alert">{t('Drawing budget unavailable.', '绘图预算不足。')}</p>
          )}
          <div className={css.actions}>
            <button data-cancel className={css.secondary} onClick={close}>
              {modal === 'replace'
                ? t('Keep current', '保留当前选择')
                : modal === 'requested'
                  ? t('Close', '关闭')
                  : cancel}
            </button>
            {modal === 'upload' && (
              <>
                <button className={css.secondary} onClick={draw}>
                  {t('Review drawing request', '核对绘图请求')}
                </button>
                <button
                  className={primary}
                  disabled={!files.illustration && !files.silhouette}
                  onClick={submit}
                >
                  {upload}
                </button>
              </>
            )}
            {modal === 'draw' && (
              <button
                className={primary}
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
              </button>
            )}
            {modal === 'replace' && (
              <button
                className={css.replace}
                onClick={() =>
                  updateAssets(
                    id,
                    {
                      action: 'select',
                      version,
                      rights,
                      original: true,
                      recognizable: true,
                      matches: true,
                    },
                    back,
                    close,
                  )
                }
              >
                {t('Replace draft files', '替换草稿素材')}
              </button>
            )}
          </div>
        </Modal>
      )}
    </fieldset>
  )
}
