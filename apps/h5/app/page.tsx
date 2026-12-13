'use client'

import { useEffect, useRef, useState } from 'react'
import { CurrentDiscovery, Collection, useJournal } from './discovery'
import { preview, submit, testGuestId, type Discovery, type Preview } from './observations'
import { Viewfinder, Icon } from './viewfinder'
import s from './capture.module.css'

export default function Capture() {
  const camera = useRef<HTMLInputElement>(null)
  const [english, setEnglish] = useState(false)
  const [shot, setShot] = useState<Preview>()
  const [collection, setCollection] = useState<'journal' | 'guide'>()
  const [saved, setSaved] = useState<Discovery>()
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<'image' | 'invite' | 'submit'>()
  const [testId, setTestId] = useState<string>()
  const tr = (zh: string, en: string) => (english ? en : zh)
  const messages = {
    image: tr('无法读取照片，请重拍。', 'Cannot open this photo. Retake it.'),
    invite: tr('需要邀请资格才能提交。', 'An invitation is required.'),
    submit: tr('未能确认保存。请重试或查看日志。', 'Save not confirmed. Retry or check your journal.'),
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
    setCollection(undefined)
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
  async function confirm() {
    if (!shot || busy) return
    setBusy(true)
    setNotice(undefined)
    setAttempted(true)
    try {
      const receipt = await submit(shot)
      setSaved({ ...receipt, stage: 'queued', species: null, card: null })
      setShot(undefined)
    } catch (error) {
      const ineligible = (error as { code?: string })?.code === 'ineligible'
      if (ineligible) {
        setAttempted(false)
        setTestId(await testGuestId())
      }
      setNotice(ineligible ? 'invite' : 'submit')
    } finally {
      setBusy(false)
    }
  }

  const history = useJournal(collection === 'journal' && !saved, saved?.id)
  function openCollection(view: 'journal' | 'guide') {
    setSaved(undefined)
    setCollection(view)
    setNotice(undefined)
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
      {saved ? (
        <CurrentDiscovery key={saved.id} initial={saved} english={english} />
      ) : collection ? (
        <Collection
          history={history}
          guide={collection === 'guide'}
          english={english}
          onSelect={setSaved}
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
      {process.env.NEXT_PUBLIC_DEVELOP_TESTERS === '1' && (
        <div className={s.saved}>
          {tr('测试环境 · 固定返回家猫样卡', 'Test environment · Fixed cat sample')}
          {notice === 'invite' && testId && (
            <div style={{ overflowWrap: 'anywhere' }}>
              {tr('本机测试编号（仅私下提供给管理员）', 'Test ID (share privately with the admin)')}
              <br />
              <code>{testId}</code>
            </div>
          )}
        </div>
      )}
      <div role="status" className={busy ? s.saved : s.alert}>
        {busy ? tr('处理中…', 'Working…') : notice && messages[notice]}
      </div>
      <div className={s.controls}>
        {collection && (
          <button
            disabled={busy}
            onClick={() => {
              if (saved) setSaved(undefined)
              else setCollection(undefined)
              setNotice(undefined)
            }}
          >
            {tr('返回', 'Back')}
          </button>
        )}
        {!collection && shot && (
          <button disabled={busy} onClick={capture}>
            {tr('重拍', 'Retake')}
          </button>
        )}
        {(!collection || !shot) && (
          <button className={s.primary} disabled={busy} onClick={shot ? confirm : capture}>
            <Icon name={shot ? 'check' : 'camera'} />
            {shot
              ? attempted
                ? tr('重试', 'Retry')
                : tr('确认提交', 'Confirm')
              : saved
                ? tr('再拍一只', 'Capture again')
                : tr('拍照', 'Capture')}
          </button>
        )}
      </div>
      {!collection && (!shot || attempted || !!history.entries?.length) && (
        <nav className={s.controls}>
          <button disabled={busy} className={s.log} onClick={() => openCollection('journal')}>
            <Icon name="book" />
            <span>
              {log}
              {history.unread && <small className={s.unread}>{tr('有新卡', 'New card')}</small>}
            </span>
          </button>
          <button disabled={busy} className={s.log} onClick={() => openCollection('guide')}>
            {tr('图鉴', 'Field guide')}
          </button>
        </nav>
      )}
    </main>
  )
}
