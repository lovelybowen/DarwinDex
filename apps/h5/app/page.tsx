'use client'

import { useEffect, useRef, useState } from 'react'
import { journal, preview, submit, type Observation, type Preview } from './observations'
import { Viewfinder, Icon } from './viewfinder'
import s from './capture.module.css'

export default function Capture() {
  const camera = useRef<HTMLInputElement>(null)
  const [english, setEnglish] = useState(false)
  const [shot, setShot] = useState<Preview>()
  const [entries, setEntries] = useState<Observation[]>()
  const [saved, setSaved] = useState<Observation>()
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<'image' | 'invite' | 'read' | 'submit'>()
  const tr = (zh: string, en: string) => (english ? en : zh)
  const messages = {
    image: tr('无法读取照片，请重拍。', 'Cannot open this photo. Retake it.'),
    invite: tr('需要邀请资格才能提交。', 'An invitation is required.'),
    read: tr('日志加载失败，请重试。', 'Could not load the journal. Try again.'),
    submit: tr('未能确认保存。请重试或查看日志。', 'Save not confirmed. Retry or check your journal.'),
    saved: tr('已保存到私有日志。', 'Saved to your private journal.'),
  }
  useEffect(
    () => () => {
      if (shot) URL.revokeObjectURL(shot.url)
    },
    [shot],
  )

  function capture() {
    setNotice(undefined)
    setShot(undefined)
    setAttempted(false)
    setSaved(undefined)
    setEntries(undefined)
    camera.current?.click()
  }
  async function showPreview(file: File) {
    setBusy(true)
    setNotice(undefined)
    try {
      setShot(await preview(file))
    } catch {
      setNotice('image')
    } finally {
      setBusy(false)
    }
  }
  async function openJournal() {
    setBusy(true)
    setNotice(undefined)
    try {
      setEntries(await journal())
      setSaved(undefined)
    } catch {
      setNotice('read')
    } finally {
      setBusy(false)
    }
  }
  async function confirm() {
    if (!shot || busy) return
    setBusy(true)
    setNotice(undefined)
    setAttempted(true)
    try {
      setSaved(await submit(shot))
      setShot(undefined)
    } catch (error) {
      const ineligible = (error as { code?: string })?.code === 'ineligible'
      if (ineligible) setAttempted(false)
      setNotice(ineligible ? 'invite' : 'submit')
    } finally {
      setBusy(false)
    }
  }

  const log = tr('私有日志', 'Private journal')
  return (
    <main className={s.shell} lang={english ? 'en' : 'zh-CN'}>
      <header className={s.header}>
        <strong>
          <Icon name="paw" />
          DarwinDex
        </strong>
        <button className={s.language} onClick={() => setEnglish(!english)}>
          {tr('EN', '中文')}
        </button>
      </header>
      <input
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        ref={camera}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void showPreview(file)
        }}
      />
      {entries || saved ? (
        <Journal
          english={english}
          entries={saved ? [saved] : (entries ?? [])}
          heading={saved ? messages.saved : log}
        />
      ) : (
        <section>
          <div className={s.screen}>
            {shot ? <img src={shot.url} alt={tr('照片预览', 'Photo preview')} /> : <Viewfinder />}
            <h1>
              {shot
                ? attempted
                  ? tr('保存待确认', 'Awaiting receipt')
                  : tr('照片预览 · 未提交', 'Preview · Not submitted')
                : tr('野外观察', 'Field camera')}
            </h1>
          </div>
          <p className={s.guide}>
            {shot
              ? attempted
                ? tr('可在私有日志查看。', 'Check your private journal.')
                : tr('确认后才会上传，照片会移除定位信息。', 'Confirm to upload without location data.')
              : tr('保持距离，尽量只对准一只动物。', 'Keep your distance. Focus on one animal.')}
          </p>
        </section>
      )}
      <div role="status" className={busy ? s.saved : s.alert}>
        {busy ? tr('处理中…', 'Working…') : notice && messages[notice]}
      </div>
      <div className={s.controls}>
        {entries && (
          <button
            disabled={busy}
            onClick={() => {
              setEntries(undefined)
              setNotice(undefined)
            }}
          >
            {tr('返回', 'Back')}
          </button>
        )}
        {!entries && shot && (
          <button disabled={busy} onClick={capture}>
            {tr('重拍', 'Retake')}
          </button>
        )}
        {(!entries || !shot) && (
          <button className={s.primary} disabled={busy} onClick={shot ? confirm : capture}>
            <Icon name={shot ? 'check' : 'camera'} />
            {shot
              ? attempted
                ? tr('重试', 'Retry')
                : tr('确认提交', 'Confirm')
              : tr('拍照', 'Capture')}
          </button>
        )}
      </div>
      {!entries && (!shot || attempted) && (
        <button disabled={busy} className={s.log} onClick={openJournal}>
          <Icon name="book" />
          {log}
        </button>
      )}
    </main>
  )
}

function Journal({
  english,
  entries,
  heading,
}: {
  english: boolean
  entries: Observation[]
  heading: string
}) {
  return (
    <section className={s.journal}>
      <h1>
        <Icon name="book" />
        {heading}
      </h1>
      {!entries.length && <p>{english ? 'No observations yet.' : '还没有保存的观察。'}</p>}
      <ol>
        {entries.map((entry) => (
          <li key={entry.id}>
            <strong>
              {english ? 'Observation' : '观察'} #{entry.id.slice(0, 8)}
            </strong>
            <span>{english ? 'Queued' : '排队中'}</span>
            <time dateTime={entry.receivedAt}>
              {new Date(entry.receivedAt).toLocaleString(english ? 'en-GB' : 'zh-CN')}
            </time>
          </li>
        ))}
      </ol>
    </section>
  )
}
