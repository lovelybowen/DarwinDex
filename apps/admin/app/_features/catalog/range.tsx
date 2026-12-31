import { Textarea } from '../../_ui/base/textarea'
import { Globe, BookOpen } from 'lucide-react'
import { Input } from '../../_ui/base/input'
import { scrollToContentStart } from '../../_lib/scroll'
import { Button } from '../../_ui/base/button'
import { ActionBar } from '../../_ui/action-bar'
import { useId, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import type { AssetProps } from './artwork'
import { Modal } from './editing'
import { useLeaveGuard } from '../../_lib/leave-guard'
import { labels } from './source'
import { providers } from './identity'
import ui from './species.module.css'
import css from './catalog.module.css'

type RecordFields = components['schemas']['RangeRecord']
export function Range({
  t,
  record,
  editing,
  name,
  back,
  readOnly,
  embedded,
}: AssetProps & { embedded?: boolean }) {
  const { busy, message, updateAssets } = editing
  const formId = useId()
  const { version, distribution, status, selected } = editing.assets!
  const id = record.speciesId
  const [dialog, setDialog] = useState<'inspect' | 'attach' | 'hide'>()
  const [invalid, setInvalid] = useState(false)
  const [fields, setFields] = useState<RecordFields>({
    url: '',
    version: '',
    date: '',
    license: '',
    processing: '',
    attribution: '',
  })
  const [verifiedVersion, setVerifiedVersion] = useState<number>()
  const [file, setFile] = useState<File>()
  const pending =
    dialog === 'attach' &&
    !!(file || verifiedVersion !== undefined || Object.values(fields).some(Boolean))
  const canDiscard = useLeaveGuard(pending, t)
  const close = () => {
    if (!busy) {
      setDialog(undefined)
      setInvalid(false)
      setFile(undefined)
      setVerifiedVersion(undefined)
    }
  }

  const inspect = t('Inspect current GeoJSON', '查看当前 GeoJSON')
  const attach = distribution ? t('Replace map', '替换分布地图') : t('Add map', '添加分布地图')
  const hide = t('Hide range', '隐藏分布')
  const verified = verifiedVersion === version
  const ready = file && verified && Object.values(fields).every((value) => value.trim())
  const guide = record.source
  async function save() {
    if (busy || !verified) return
    if (!file || !file.size || file.size > 512 * 1024) return setInvalid(true)
    try {
      const geojson = await file.text()
      updateAssets(id, { action: 'range', version, record: fields, geojson, verified: true }, close)
    } catch {
      setInvalid(true)
    }
  }
  const field = (key: keyof RecordFields) => (
    <label key={key}>
      {labels(t)[key]}
      <Input
        type={key === 'url' ? 'url' : key === 'date' ? 'date' : 'text'}
        required
        maxLength={key === 'url' ? 1024 : 500}
        value={fields[key]}
        onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
      />
    </label>
  )
  if (!readOnly && dialog === 'attach')
    return (
      <>
        <form
          id={formId}
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <fieldset className={css.stack} disabled={busy}>
            {status === 'conflict' && (
              <div className={css.plate} role="alert">
                {t(
                  'Sources changed. Check the latest record before saving again.',
                  '出处已更新，请核对最新记录后再保存。',
                )}
                {distribution ? (
                  <>
                    {Object.entries(distribution.record).map(([key, value]) => (
                      <div key={key}>
                        {labels(t)[key as keyof RecordFields]} · {value}
                      </div>
                    ))}
                    <small>SHA-256 · {distribution.digest}</small>
                  </>
                ) : (
                  t('No range selected.', '暂无分布。')
                )}
              </div>
            )}
            {invalid && <p role="alert">{t('Check file size and format.', '请核对文件大小和格式。')}</p>}
            <div className={css.columns}>
              <section>
                <h2>{attach}</h2>
                {field('url')}
                {field('version')}
                {field('date')}
                <label>
                  GeoJSON · MultiPolygon · 512 KiB
                  <input
                    type="file"
                    accept=".json,.geojson"
                    required
                    onChange={(e) => {
                      setFile(e.target.files?.[0])
                      setInvalid(false)
                      setVerifiedVersion(undefined)
                    }}
                  />
                </label>
                <small>
                  {t(
                    'Include source and precision in English and Chinese. Explain prediction limits.',
                    '请填写中英文 source 和 precision，说明预测精度限制。',
                  )}
                </small>
              </section>
              <section>
                <h2>{t('License & credit', '许可与署名')}</h2>
                {field('license')}
                {field('attribution')}
                {field('processing')}
                <label className={css.plainToggle}>
                  <input
                    type="checkbox"
                    required
                    checked={verified}
                    onChange={(e) => setVerifiedVersion(e.target.checked ? version : undefined)}
                  />
                  {t(
                    'Source, rights and precision verified. No private locations.',
                    '已核对出处、许可和精度，未使用私人地点。',
                  )}
                </label>
              </section>
            </div>
          </fieldset>
        </form>
        <ActionBar className={ui.footer}>
          {message ?? (
            <small>
              {distribution
                ? t('Saving replaces the current draft map.', '保存后将替换当前草稿的分布地图。')
                : t('Map changes are saved separately.', '分布地图单独保存。')}
            </small>
          )}
          <div className={ui.buttons}>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (!canDiscard()) return
                editing.clear()
                close()
              }}
            >
              {t('Cancel', '取消')}
            </Button>
            <Button
              type="submit"
              disabled={busy || !ready}
              title={
                !ready
                  ? t(
                      'Complete the source, upload a map and verify rights.',
                      '请补齐出处、上传地图并核实许可。',
                    )
                  : undefined
              }
              form={formId}
            >
              {t('Save range', '保存分布')}
            </Button>
          </div>
        </ActionBar>
      </>
    )
  return (
    <>
      {!embedded && <h1>{name}</h1>}
      {status === 'conflict' && (
        <p role="alert">
          {t('Sources changed. Review the latest version.', '出处已更新，请重新核对。')}
        </p>
      )}
      <div className={ui.rangeColumns}>
        <section>
          <h2 className={ui.heading}>
            <BookOpen /> {t('Field guide source', '图鉴出处')}
          </h2>
          {guide ? (
            <div className={css.lines}>
              <div>
                {t('Provider', '资料提供方')}
                <b>{providers[guide.provider]}</b>
              </div>
              <div>
                {labels(t).url}
                <b>
                  <a href={guide.url} target="_blank" rel="noreferrer">
                    {guide.url}
                  </a>
                </b>
              </div>
              {(['version', 'date', 'license', 'attribution', 'processing'] as const).map((key) => (
                <div key={key}>
                  {labels(t)[key]}
                  <b>{guide[key]}</b>
                </div>
              ))}
            </div>
          ) : (
            <p>{t('No source details recorded.', '暂无图鉴出处。')}</p>
          )}
          {selected?.rights && (
            <div className={ui.credit}>
              <small>{t('Artwork credit and usage rights', '素材署名与使用权')}</small>
              {selected.rights}
            </div>
          )}
        </section>
        <section>
          <div className={ui.bar}>
            <h2 className={ui.heading}>
              <Globe /> {t('Predicted range', '预测分布')}
            </h2>
            <span className={distribution?.geojson ? css.published : css.draft}>
              {distribution?.geojson ? t('Attached', '已添加') : t('Map hidden', '地图已隐藏')}
            </span>
          </div>
          {distribution ? (
            <>
              {!distribution.geojson && (
                <p role="alert">
                  {t('Map unavailable. Check the original file.', '地图暂时无法读取，请核对原始文件。')}
                </p>
              )}
              <div className={css.lines}>
                <div>
                  {labels(t).url}
                  <b>
                    <a href={distribution.record.url} target="_blank" rel="noreferrer">
                      {distribution.record.url}
                    </a>
                  </b>
                </div>
                {(['version', 'date', 'license', 'attribution', 'processing'] as const).map((key) => (
                  <div key={key}>
                    {labels(t)[key]}
                    <b>{distribution.record[key]}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className={ui.noMap}>
              <svg
                width="46"
                height="46"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 5 8 3l8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15" />
              </svg>
              <b>{t('No range map attached', '尚未添加分布地图')}</b>
              <p>
                {t(
                  'A map is optional. Only attach verified boundaries.',
                  '没有可靠的分布数据时可留空，不影响物种发布。',
                )}
              </p>
            </div>
          )}
        </section>
      </div>
      <ActionBar className={ui.footer}>
        <Button variant="outline" disabled={busy} onClick={back}>
          {t('Back to list', '返回列表')}
        </Button>
        {message}
        <div className={ui.buttons}>
          {distribution?.geojson && (
            <Button variant="outline" disabled={busy} onClick={() => setDialog('inspect')}>
              {inspect}
            </Button>
          )}
          {!readOnly && distribution && (
            <Button variant="destructive" disabled={busy} onClick={() => setDialog('hide')}>
              {hide}
            </Button>
          )}
          {!readOnly && (
            <Button
              disabled={busy}
              onClick={() => {
                editing.clear()
                setDialog('attach')
                scrollToContentStart()
              }}
            >
              {attach}
            </Button>
          )}
        </div>
      </ActionBar>
      {dialog && (
        <Modal title={{ inspect, hide, attach }[dialog]} close={close}>
          {dialog === 'inspect' && (
            <>
              <small>SHA-256 · {distribution?.digest}</small>
              <Textarea
                className="resize-y min-h-56 font-mono text-xs"
                readOnly
                rows={12}
                value={distribution?.geojson ?? ''}
              />
            </>
          )}
          {dialog === 'hide' && (
            <p>
              {t(
                'This removes the map from the draft. To show it again, upload the GeoJSON again.',
                '将从当前草稿中移除分布地图。再次显示时需要重新上传 GeoJSON。',
              )}
            </p>
          )}
          <div className={css.actions}>
            <Button variant="outline" disabled={busy} data-cancel onClick={close}>
              {dialog === 'hide' ? t('Cancel', '取消') : t('Back', '返回')}
            </Button>
            {dialog === 'hide' && !readOnly && (
              <Button
                disabled={busy}
                variant="danger"
                onClick={() => {
                  close()
                  updateAssets(id, { action: 'hide', version })
                }}
              >
                {t('Confirm hide', '确认隐藏')}
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
