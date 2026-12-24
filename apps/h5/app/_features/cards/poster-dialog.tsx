import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Handheld } from '../../_ui/handheld'
import { Loading } from '../../_ui/loading'
import { Icon } from '../../_ui/icon'
import sheet from '../../_ui/card-sheet.module.css'
import { drawPoster, type Poster } from '@darwindex/ui/poster'
import s from './poster-dialog.module.css'

export type PosterAction = { mode: 'preview' | 'share'; countdown?: ReactNode; close: () => void }

function png(canvas: HTMLCanvasElement) {
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(new File([blob], 'DarwinDex.png', { type: 'image/png' })) : reject()),
      'image/png',
    ),
  )
}

function save(file: File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function PosterDialog({ data, action }: { data: Poster; action: PosterAction }) {
  const { english } = data
  const tr = (zh: string, en: string) => (english ? en : zh)
  const preview = action.mode === 'preview'
  const dialog = useRef<HTMLDialogElement>(null)
  const artwork = useRef<HTMLButtonElement>(null)
  const [zoom, setZoom] = useState(false)
  const [result, setResult] = useState<'drawing' | 'failed' | 'ready' | File>('drawing')
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    let live = true
    async function render() {
      const canvas = await drawPoster(data)
      if (!live) return
      if (preview) {
        artwork.current!.replaceChildren(canvas)
        setResult('ready')
        return
      }
      const file = await png(canvas)
      if (!live) return
      const payload = { files: [file] }
      try {
        if (!navigator.share || !navigator.canShare?.(payload)) return setResult(file)
        await navigator.share(payload)
      } catch (error) {
        if (!live) return
        if (!(error instanceof DOMException && error.name === 'AbortError')) return setResult(file)
      }
      if (live) action.close()
    }
    void render().catch(() => {
      if (live) setResult('failed')
    })
    return () => {
      live = false
    }
  }, [attempt])
  const failed = result === 'failed'
  const preparing = tr('正在生成卡面…', 'Preparing your card…')
  if (!preview && result === 'drawing') {
    return (
      <dialog ref={dialog} className={s.preparing} aria-label={preparing} onCancel={action.close}>
        <Loading placement="page" className={s.shade}>
          {preparing}
        </Loading>
      </dialog>
    )
  }
  const tryAgain = (
    <button
      className={preview ? s.retry : sheet.primary}
      onClick={() => {
        setResult('drawing')
        retry((n) => n + 1)
      }}
    >
      {tr('重试', 'TRY AGAIN')}
    </button>
  )
  const title = tr('预览', 'PREVIEW')
  return (
    <dialog
      ref={dialog}
      className={preview ? s.preview : sheet.sheet + ' ' + s.exportSheet}
      aria-label={preview ? title : tr('分享卡片', 'Share card')}
      onCancel={action.close}
    >
      {preview ? (
        <Handheld
          title={title}
          english={english}
          secondary={<div className={s.timer}>{action.countdown}</div>}
          primary={
            <button data-key="neutral" onClick={action.close}>
              {tr('关闭预览', 'CLOSE PREVIEW')}
            </button>
          }
        >
          <div className={s.layout}>
            {failed ? (
              tryAgain
            ) : (
              <>
                {result === 'drawing' && <Loading>{preparing}</Loading>}
                <div className={s.viewport} hidden={result !== 'ready'}>
                  <button
                    ref={artwork}
                    aria-label={zoom ? tr('还原卡面', 'Reset zoom') : tr('放大卡面', 'Zoom in')}
                    aria-pressed={zoom}
                    onClick={() => setZoom(!zoom)}
                  />
                </div>
              </>
            )}
          </div>
        </Handheld>
      ) : (
        <>
          <div className={sheet.summary}>
            <img src={data.art} alt="" />
            <div>
              <b>{data.name}</b>
              <i>{data.scientificName}</i>
            </div>
          </div>
          {failed ? (
            <>
              <h2>{tr('图片未生成', 'Image not ready')}</h2>
              <p>
                {tr(
                  '图片生成失败，卡片仍在图鉴中。',
                  'We couldn’t create the image. Your card is still in your Dex.',
                )}
              </p>
              <p>{tr('重试不扣扫描次数。', 'Try again without using another scan.')}</p>
              {tryAgain}
            </>
          ) : (
            result instanceof File && (
              <>
                <h2>{tr('保存卡片', 'Save your card')}</h2>
                <p>
                  {tr(
                    '无法直接分享图片。请先保存 PNG，再到相册发送。',
                    'This browser can’t share images directly. Save the PNG, then send it from your photos.',
                  )}
                </p>
                <p>
                  {tr('1200 x 1600 · 不含原照或位置', '1200 x 1600 · No original photo or location')}
                </p>
                <button
                  className={sheet.primary}
                  onClick={() => {
                    save(result)
                    action.close()
                  }}
                >
                  <Icon name="download" />
                  {tr('保存图片', 'SAVE IMAGE')}
                </button>
              </>
            )
          )}
          <button className={s.cancel} onClick={action.close}>
            {failed ? tr('返回卡片', 'Back to card') : tr('取消', 'Cancel')}
          </button>
        </>
      )}
    </dialog>
  )
}
