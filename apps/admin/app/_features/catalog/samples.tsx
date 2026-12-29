import { Button } from '../../_ui/base/button'
import { useEffect, useState } from 'react'
import type { Translate } from './identity'
import { Modal, type Decision } from './editing'
import css from './preview.module.css'

type Slot = keyof Decision['samples']

function Sample({
  label,
  t,
  change,
  file,
  select,
}: {
  file?: File
  select: (file?: File) => void
  label: string
  t: Translate
  change: (hash?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!file) return
    let active = true
    const url = URL.createObjectURL(file)
    async function load() {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file!.type)) throw Error()
      const image = new Image()
      image.src = url
      await image.decode()
      const digest = await crypto.subtle.digest('SHA-256', await file!.arrayBuffer())
      if (!active) return
      setPreview(url)
      change(Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join(''))
    }
    load().catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [file])
  return (
    <div>
      <label className={css.sample}>
        {preview ? <img src={preview} alt={label} /> : <span>+</span>}
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={label}
          onChange={(e) => {
            setFailed(false)
            setPreview(undefined)
            change()
            select(e.target.files?.[0])
          }}
        />
      </label>
      {preview && open && (
        <Modal title={label} close={() => setOpen(false)}>
          <img className={css.full} src={preview} alt={label} />
          <Button variant="ghost" data-cancel onClick={() => setOpen(false)}>
            {t('Back', '返回')}
          </Button>
        </Modal>
      )}
      {failed && <small role="alert">{t('Invalid image', '无效图片')}</small>}
      {preview && <button onClick={() => setOpen(true)}>{t('Inspect', '查看')}</button>}
    </div>
  )
}

export function Samples({
  t,
  change,
  files,
  select,
}: {
  files: Partial<Record<Slot, File>>
  select: (slot: Slot, file?: File) => void
  t: Translate
  change: (slot: Slot, hash?: string) => void
}) {
  const slots: Record<Slot, string> = {
    appearance: t('Appearance', '外观'),
    pose: t('Pose', '姿态'),
    lighting: t('Lighting', '光线'),
    similar: t('Similar species', '相似种'),
  }
  return (
    <section>
      <h2>{t('Test samples', '测试样本')}</h2>
      <div className={css.samples}>
        {(Object.keys(slots) as Slot[]).map((slot) => (
          <Sample
            key={slot}
            file={files[slot]}
            select={(file) => select(slot, file)}
            label={slots[slot]}
            t={t}
            change={(hash) => change(slot, hash)}
          />
        ))}
        <div>
          {t('Review different poses, coats and lighting', '核对不同姿态、外观和光线')}
          <small>
            {t(
              'Choose four distinct, verified photos. Only file hashes are saved.',
              '选择四张不同的已核实照片，只保存文件摘要。',
            )}
          </small>
        </div>
      </div>
    </section>
  )
}
