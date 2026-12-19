import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import type { AssetProps } from './artwork'
import { Modal, primary } from './editing'
import { labels, Sources, RecordDetails } from './source'
import css from './catalog.module.css'

type RecordFields = components['schemas']['RangeRecord']
export function Range({ t, record, editing, name, back }: AssetProps) {
  const { busy, message, updateAssets } = editing
  const { version, distribution, status } = editing.assets!
  const id = record.speciesId
  const [dialog, setDialog] = useState<'source' | 'inspect' | 'attach'>()
  const [invalid, setInvalid] = useState(false)
  const [fields, setFields] = useState<RecordFields>({
    url: '',
    version: '',
    date: '',
    license: '',
    processing: '',
    attribution: '',
  })
  const [file, setFile] = useState<File>()
  const close = () => {
    if (!busy) {
      setDialog(undefined)
      setInvalid(false)
      setFile(undefined)
    }
  }

  const source = t('Source details', '出处详情')
  const inspect = t('Inspect current GeoJSON', '查看当前 GeoJSON')
  const attach = t('Attach GeoJSON', '添加 GeoJSON')
  async function save() {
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
      <input
        type={key === 'url' ? 'url' : key === 'date' ? 'date' : 'text'}
        required
        maxLength={key === 'url' ? 1024 : 500}
        value={fields[key]}
        onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
      />
    </label>
  )
  if (dialog === 'attach')
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <fieldset className={css.stack} disabled={busy}>
          <div className="row">
            <div>
              <h1>{t('Add a source', '补录出处')}</h1>
              <p>
                {record.scientificName} · {id}
              </p>
            </div>
            <div className={css.actions}>
              <button type="button" className={css.secondary} onClick={close}>
                {t('Back', '返回')}
              </button>
              <button className={primary}>{t('Save source', '保存出处')}</button>
            </div>
          </div>
          {message}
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
              <h2>{t('Identity', '物种身份')}</h2>
              {field('url')}
              {field('version')}
              <label>
                GeoJSON · MultiPolygon · 512 KiB
                <input
                  type="file"
                  accept=".json,.geojson"
                  required
                  onChange={(e) => setFile(e.target.files?.[0])}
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
              <h2>{t('Attribution', '作者信息')}</h2>
              {field('date')}
              {field('license')}
              {field('attribution')}
              {field('processing')}
              <label className={css.plainToggle}>
                <input key={version} type="checkbox" required />
                {t(
                  'Source, rights and precision verified. No private locations.',
                  '已核对出处、许可和精度，未使用私人地点。',
                )}
              </label>
            </section>
          </div>
        </fieldset>
      </form>
    )
  return (
    <fieldset disabled={busy} className={css.stack}>
      <div className="row">
        <div>
          <h1>{t('Sources & Range', '出处与分布')}</h1>
          <small>
            {name} · {record.scientificName} · {id}
          </small>
        </div>
        <div className={css.actions}>
          <button className={css.secondary} onClick={back}>
            {t('Back', '返回')}
          </button>
          <button className={css.secondary} onClick={() => setDialog('source')}>
            {source}
          </button>
          <button
            className={primary}
            onClick={() => {
              editing.clear()
              setDialog('attach')
              window.scrollTo(0, 0)
            }}
          >
            {attach}
          </button>
        </div>
      </div>
      {!dialog && message}
      {status === 'conflict' && (
        <p role="alert">
          {t('Sources changed. Review the latest version.', '出处已更新，请重新核对。')}
        </p>
      )}
      <div className={css.columns}>
        <div className={css.stack}>
          <section>
            <h2>{t('Taxonomy', '分类')}</h2>
            <RecordDetails record={record} t={t} />
          </section>
          <section>
            <h2>{t('Field guide', '图鉴资料')}</h2>
            {record.source ? (
              <>
                <a href={record.source.url} target="_blank" rel="noreferrer">
                  {record.source.url}
                </a>
                <div className={css.lines}>
                  <div>
                    {t('Rights & attribution', '许可与署名')}
                    <b>
                      {record.source.license} · {record.source.attribution}
                    </b>
                  </div>
                </div>
              </>
            ) : (
              t('No source details recorded.', '暂无详细资料。')
            )}
          </section>
        </div>
        <div className={css.stack}>
          <section>
            <h2>{t('Predicted range', '预测分布')}</h2>
            {distribution && (
              <>
                <a className={css.plate} href={distribution.record.url} target="_blank" rel="noreferrer">
                  {distribution.record.url}
                  <small>
                    {distribution.record.version} · {distribution.record.date}
                  </small>
                </a>
                <div className={css.lines}>
                  {(['license', 'processing', 'attribution'] as const).map((k) => (
                    <div key={k}>
                      {labels(t)[k]}
                      <b>{distribution.record[k]}</b>
                    </div>
                  ))}
                </div>
                <div className={css.actions}>
                  {distribution.geojson && (
                    <button onClick={() => setDialog('inspect')}>{inspect}</button>
                  )}
                  <button onClick={() => updateAssets(id, { action: 'hide', version })}>
                    {t('Hide range', '隐藏分布')}
                  </button>
                </div>
              </>
            )}
            {!distribution?.geojson && (
              <div className="note warn">
                {t(
                  'Range hidden until verified. The species can be published without a map. Never infer a boundary from text.',
                  '无可靠分布时隐藏地图，仍可发布物种。不可根据文字推算边界。',
                )}
              </div>
            )}
          </section>
          <section>
            <h2>{t('Source record', '出处记录')}</h2>
            <small>{t('Credit and changes', '署名与加工')}</small>
            <div className={css.plate}>
              {editing.assets!.selected?.rights ??
                t('Check original licensing before release.', '发布前请核对原始许可。')}
            </div>
            <small>
              {t(
                'Keep separate records for taxonomy, facts, maps and artwork.',
                '分类、知识、地图和素材的出处分别记录。',
              )}
            </small>
          </section>
        </div>
      </div>
      {dialog && (
        <Modal title={{ inspect, source, attach }[dialog]} close={close}>
          {dialog === 'source' && <Sources t={t} record={record} />}
          {dialog === 'inspect' && (
            <>
              <small>SHA-256 · {distribution?.digest}</small>
              <textarea readOnly rows={12} value={distribution?.geojson ?? ''} />
            </>
          )}
          <div className={css.actions}>
            <button className={css.secondary} data-cancel onClick={close}>
              {t('Back', '返回')}
            </button>
          </div>
        </Modal>
      )}
    </fieldset>
  )
}
