import { useEffect, useRef, useState, type TouchEvent } from 'react'
import type { ScannerState, ScanOutcome } from './scan-client'
import type { Receipt } from './collection-client'
import { ScanResult } from './scan-result'
import { Handheld } from './handheld'
import { Icon } from './viewfinder'
import { objectPosition, useCamera } from './camera'
import form from './sign-in.module.css'
import s from './scanner.module.css'

export type Props = {
  english: boolean
  returning: boolean
  navigate: (destination: 'dex' | 'profile', live: boolean) => void
}

export function Scanner({
  english,
  returning,
  navigate,
  stateInfo,
  saved,
  outcome,
  dismiss,
  capture,
  failed,
}: Props & {
  saved?: Receipt
  stateInfo: ScannerState
  outcome?: ScanOutcome
  dismiss: () => void
  capture: (video: HTMLVideoElement) => void
  failed: boolean
}) {
  const { restriction, remaining, allowance, extraRemaining } = stateInfo
  const tr = (zh: string, en: string) => (english ? en : zh)
  const { video, state, controls, actions, retry } = useCamera(!restriction && !outcome)
  const live = state === 'live'
  const opening = state === 'opening'
  const unsupported = state === 'unsupported'
  const [link, setLink] = useState('')
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [link])
  const [details, setDetails] = useState(!returning && !stateInfo.returning)
  const [online, setOnline] = useState(true)
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)

  useEffect(() => {
    const change = () => setOnline(navigator.onLine)
    change()
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])

  async function copyLink() {
    setLink('')
    const url = new URL('/', window.location.origin).href
    try {
      await navigator.clipboard.writeText(url)
      setLink(tr('链接已复制。', 'Link copied.'))
    } catch {
      setLink(tr('请手动复制链接 ', 'Copy this link manually ') + url)
    }
  }

  function zoom(event: TouchEvent<HTMLVideoElement>) {
    const [a, b] = Array.from(event.touches)
    if (!a || !b || controls.zoom === undefined) {
      pinch.current = null
      return
    }
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    if (!distance) return
    if (!pinch.current) pinch.current = { distance, zoom: controls.zoom }
    else actions.current?.zoom((pinch.current.zoom * distance) / pinch.current.distance)
  }

  function leave(destination: 'dex' | 'profile') {
    if (outcome) dismiss()
    navigate(destination, live)
  }
  const success = saved && (
    <span className={s.saved} role="status">
      {tr('已保存到图鉴', 'Saved to Dex')} · {saved.commonName[english ? 'en' : 'zh']} ×{saved.copies}
      {saved.dailyXp > 0 && ' +' + saved.dailyXp + '\u00a0XP'}
    </span>
  )
  const navigation = (
    <nav className={s.nav}>
      <button
        type="button"
        data-key="side"
        onClick={() => leave('dex')}
        className={stateInfo.unread ? s.unread : undefined}
        aria-description={stateInfo.unread ? tr('有新收藏', 'New collection') : undefined}
      >
        <svg aria-hidden viewBox="0 0 20 20">
          <path d="M1 1h8v8H1zM11 1h8v8h-8zM1 11h8v8H1zM11 11h8v8h-8z" />
        </svg>
        {tr('图鉴', 'DEX')}
      </button>
      <div className={s.display} role="status" data-large={remaining >= 100}>
        {live && !online ? tr('已离线', 'OFFLINE') : tr('剩余次数', 'SCANS LEFT')}
        <strong>
          {extraRemaining > 0
            ? tr(`${remaining} 次`, `${remaining} ${remaining === 1 ? 'SCAN' : 'SCANS'}`)
            : `${remaining}/${allowance}`}
        </strong>
      </div>
      <button type="button" data-key="side" onClick={() => leave('profile')}>
        <svg aria-hidden viewBox="0 0 20 20">
          <path d="M7 1h6v2h2v6h-2v2H7V9H5V3h2zM4 12h12v2h2v5H2v-5h2z" />
        </svg>
        {tr('个人资料', 'PROFILE')}
      </button>
    </nav>
  )
  if (outcome)
    return (
      <ScanResult
        english={english}
        outcome={outcome}
        state={stateInfo}
        navigation={navigation}
        again={dismiss}
      />
    )
  if (restriction) {
    const limit = restriction === 'exhausted'
    const paused = restriction === 'paused'
    return (
      <Handheld
        english={english}
        blocked={!limit}
        secondary={navigation}
        title={limit ? tr('今日扫描', 'TODAY’S SCANS') : tr('取景器', 'SCANNER')}
        primary={
          <button data-key="main" type="button" disabled>
            {limit ? (
              tr('次数已用尽', 'NO SCANS LEFT')
            ) : paused ? (
              tr('已暂停', 'PAUSED')
            ) : (
              <span className={s.unavailable}>{tr('暂不可用', 'UNAVAILABLE')}</span>
            )}
          </button>
        }
      >
        <div className={form.form}>
          {success}
          {limit ? (
            <DailyLimit english={english} balance={stateInfo} />
          ) : (
            <div className={form.spot}>
              <svg aria-hidden viewBox="0 0 20 20" fillRule="evenodd">
                <path d="M5 1H15V3H17V5H19V15H17V17H15V19H5V17H3V15H1V5H3V3H5ZM9 4V11H15V9H11V4Z" />
              </svg>
              <h1>
                {paused
                  ? tr('扫描暂停', 'Scanning paused')
                  : tr('已达平台每日上限', 'Daily capacity reached')}
              </h1>
              <p>
                {paused
                  ? tr(
                      '平台暂时停止扫描，请稍后再试。',
                      'Scanning is temporarily unavailable for everyone. Please try again later.',
                    )
                  : tr(
                      '平台重置后可继续扫描。',
                      'We’ve reached the platform’s daily limit. Scanning resumes after the platform reset.',
                    )}
              </p>
            </div>
          )}
          <div className={s.info}>
            {limit
              ? tr(
                  '重置后再来吧。你仍可查看图鉴和个人资料。',
                  'Come back after the reset. Your Dex and Profile are always available.',
                )
              : paused
                ? tr(
                    '剩余次数不变，仍可查看图鉴和个人资料。',
                    remaining === 1
                      ? 'You still have 1 scan. You can still use your Dex and Profile.'
                      : `Your ${remaining} remaining scans are unchanged. You can still use your Dex and Profile.`,
                  )
                : tr(
                    '新的扫描暂不受理，个人次数不变。',
                    'Your personal balance has not changed. No new scan was accepted.',
                  )}
          </div>
        </div>
      </Handheld>
    )
  }
  return (
    <Handheld
      english={english}
      title={live ? tr('取景器', 'SCANNER') : tr('相机权限', 'CAMERA ACCESS')}
      blocked={!opening && !live}
      secondary={navigation}
      primary={
        <button
          type="button"
          data-key="main"
          disabled={opening || (live && !online)}
          onClick={live ? () => video.current && capture(video.current) : unsupported ? copyLink : retry}
        >
          {live ? (
            <>
              <Icon name="camera" />
              {tr('扫描', 'SCAN')}
            </>
          ) : opening ? (
            tr('正在开启相机…', 'OPENING…')
          ) : unsupported ? (
            tr('复制页面链接', 'COPY PAGE LINK')
          ) : (
            tr('重试', 'TRY AGAIN')
          )}
        </button>
      }
    >
      <div className={s.finder} hidden={!live}>
        <video
          ref={video}
          muted
          playsInline
          aria-label={tr('后置相机实时画面', 'Live rear camera')}
          style={{ objectPosition, touchAction: controls.zoom !== undefined ? 'none' : 'auto' }}
          onClick={(e) => actions.current?.focus(e.currentTarget, e.clientX, e.clientY)}
          onTouchStart={zoom}
          onTouchMove={zoom}
          onTouchEnd={zoom}
          onTouchCancel={zoom}
        />
        <div className={s.frame} aria-hidden>
          <span />
        </div>
        {controls.zoom !== undefined && <span className={s.zoom}>{controls.zoom.toFixed(1)}×</span>}
        {controls.torch !== undefined && (
          <button
            className={s.flash}
            type="button"
            aria-label={tr('闪光灯', 'Flash')}
            aria-pressed={controls.torch}
            onClick={() => actions.current?.flash()}
          >
            <svg aria-hidden viewBox="0 0 20 20" fill="currentColor" shapeRendering="crispEdges">
              <path
                fillRule="evenodd"
                d={
                  'M6 1h10v2h-2v2h-2v3h4v2h-2v2h-2v2h-2v2H8v2H6v-3h2v-4H4V7h2z' +
                  (controls.torch
                    ? ''
                    : 'M1 1h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2h-2v-2h-2v-2H8V9H6V7H4V5H2V3H1z')
                }
              />
            </svg>
          </button>
        )}
        <div className={s.notice} tabIndex={details ? 0 : undefined}>
          {failed && (
            <p role="alert">
              {tr('未能提交照片，请重新扫描。', 'Photo not submitted. Please scan again.')}
            </p>
          )}
          {success ??
            (details ? (
              tr(
                '扫描会拍摄并提交一张照片用于识别和绘图。待收藏时保留原照，丢弃或最终未成卡时清理。入鉴后保留至删卡或删号。授权管理员可查看尚存原照，访问会留痕。定位可选，仅为你保存发现地点，不用于识别。',
                'SCAN sends one photo for identification and illustration. We keep pending originals, deleting them on discard or final failure. Saved originals stay until card or account deletion. Authorized admins can view any retained photo. Access is logged. Location is optional, saved only for you and not used for identification.',
              )
            ) : (
              <button type="button" onClick={() => setDetails(true)}>
                {tr('扫描会拍摄并提交一张照片。', 'SCAN takes and sends one photo.')}
              </button>
            ))}
        </div>
      </div>
      {!live && (
        <div className={form.form}>
          {success}
          <div className={`${form.spot} ${s.access}`}>
            <Icon name="camera" />
            {opening ? (
              <p role="status">{tr('请允许使用后置相机。', 'Allow access to your rear camera.')}</p>
            ) : unsupported ? (
              <>
                <h1>{tr('请用系统浏览器打开', 'Open in your browser')}</h1>
                <p>
                  {tr(
                    '无法实时取景。请在有后置相机的手机上用 Safari 或 Chrome 打开此页。',
                    'This browser can’t show a live camera view. Open this page in Safari or Chrome on your phone.',
                  )}
                </p>
              </>
            ) : state === 'denied' ? (
              <>
                <h1>{tr('请允许使用相机', 'Allow camera access')}</h1>
                <p>
                  {tr(
                    '请在网站设置中允许使用相机后重试，也可用系统浏览器打开此页。',
                    'Allow camera access in site settings and retry, or open this page in Safari or Chrome.',
                  )}
                </p>
              </>
            ) : (
              <>
                <h1>{tr('相机已中断', 'Camera interrupted')}</h1>
                <p>
                  {tr(
                    '请关闭其他使用相机的应用后重试。',
                    'Close other apps using the camera and try again.',
                  )}
                </p>
              </>
            )}
          </div>
          {unsupported ? (
            <div className={s.info}>
              {tr(
                '用同一邮箱登录即可查看收藏。本次未扣次数。',
                'Sign in with the same email to see your collection. No scan was used.',
              )}
              {link && (
                <p ref={feedback} role="status">
                  {link}
                </p>
              )}
            </div>
          ) : (
            !opening && (
              <>
                <section className={form.box}>
                  <h2 className={s.wait}>{tr('暂时无法取景？', 'While you wait')}</h2>
                  <p>
                    {tr(
                      '仍可前往图鉴或查看个人资料。',
                      'You can still open your Dex or check your profile.',
                    )}
                  </p>
                </section>
                <div className={s.info}>
                  {tr(
                    '定位可选。拒绝定位仍可收藏卡片。',
                    'Location is optional. You can collect a card without it.',
                  )}
                </div>
              </>
            )
          )}
        </div>
      )}
    </Handheld>
  )
}

function DailyLimit({ english, balance }: { english: boolean; balance: ScannerState }) {
  const { used, resetAt, serverTime, allowance } = balance
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [now, setNow] = useState(() => (serverTime ? Date.parse(serverTime) : Date.now()))
  useEffect(() => {
    const initial = serverTime ? Date.parse(serverTime) : Date.now()
    const start = performance.now()
    const timer = setInterval(() => setNow(initial + performance.now() - start), 1000)
    return () => clearInterval(timer)
  }, [serverTime])
  const seconds = Math.max(0, Math.ceil((Date.parse(resetAt) - now) / 1000))
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return (
    <>
      <section className={form.box}>
        <h1 className={s.wait}>{tr('今日次数已用尽', 'All scans used')}</h1>
        <strong className={s.left}>{tr('剩余 0 次', '0 scans left')}</strong>
        <div className={s.detail}>
          {tr('每日免费次数', 'Daily scans left')}
          <span>0/{allowance}</span>
        </div>
        <div className={s.detail}>
          {tr('当日补发次数', 'Extra scans left')}
          <span>0</span>
        </div>
        <div className={s.detail}>
          {tr('距离重置', 'Daily reset in')}
          <span>{time}</span>
        </div>
      </section>
      <div className={s.totals}>
        <div className={form.box}>
          <strong>{used ?? '—'}</strong>
          {tr('已用次数', 'Scans used')}
        </div>
        <div className={form.box}>
          <strong>—</strong>
          {tr('已返还', 'Returned')}
        </div>
        <div className={form.box}>
          <strong>—</strong>
          {tr('获得经验', 'XP earned')}
        </div>
      </div>
      <section className={form.box}>
        <h2 className={s.wait}>{tr('今日收藏', 'Today’s collection')}</h2>
        <p>
          {balance.collectedToday === undefined
            ? '—'
            : balance.collectedToday === 0
              ? tr('暂无收藏记录', 'No collections yet.')
              : tr(
                  balance.collectedToday + '\u00a0张卡',
                  balance.collectedToday + (balance.collectedToday === 1 ? '\u00a0card' : '\u00a0cards'),
                )}
        </p>
      </section>
    </>
  )
}
