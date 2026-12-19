import { useEffect, useState, type ComponentType } from 'react'
import type { components } from '@darwindex/contracts/player'
import { prefersChinese } from '@darwindex/design/language'
import { Handheld } from '../../_ui/handheld'
import { StatusDisplay } from '../../_ui/navigation'
import { objectPosition } from './camera'
import type { Props } from './scanner'
import s from './scanner.module.css'
import w from './waiting.module.css'

type GuideData = {
  id: string
  closed: boolean
  identification: NonNullable<components['schemas']['Identification']>
}

export type ScanGuide = ComponentType<{ english: boolean; guide: GuideData; toggle: () => void }>

export type Waiting = {
  startedAt: number
  accepted: boolean
  unresolved?: boolean
  kind: 'waiting'
  photo?: Blob
  checking: boolean
  verifyingArt?: boolean
  progress?: string
  guide?: GuideData
  toggle?: () => void
}

const milestones = [15000, 30000, 60000]
function useWaitStage(startedAt: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const elapsed = Date.now() - startedAt
    const next = milestones.find((t) => elapsed < t)
    if (next === undefined) return
    const alarm = window.setTimeout(() => setNow(Date.now()), next - elapsed)
    return () => clearTimeout(alarm)
  }, [startedAt, now])
  return Math.max(now, Date.now()) - startedAt
}

export function Analyzing({
  Guide,
  english: initialEnglish,
  photo,
  startedAt,
  accepted,
  unresolved,
  navigate,
  checking,
  verifyingArt,
  guide,
  toggle,
  progress,
}: Waiting & Pick<Props, 'english' | 'navigate'> & { Guide: ScanGuide }) {
  const elapsed = useWaitStage(startedAt)
  const canLeave = elapsed >= 60000
  const [mode, setMode] = useState<'auto' | 'continue' | 'options'>('auto')
  const options = canLeave && (mode === 'options' || (mode === 'auto' && (!guide || guide.closed)))
  const hidden = guide?.closed
  const estimate = progress ?? '12%'
  const [english, setLanguage] = useState(initialEnglish)
  useEffect(() => {
    const sync = () => setLanguage(!prefersChinese())
    sync()
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!photo) return
    const src = URL.createObjectURL(photo)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [photo])
  const tr = (zh: string, en: string) => (english ? en : zh)
  const title = tr('正在核对扫描', 'Checking your scan')
  const detail = verifyingArt
    ? tr(
        '正在核对插画，请勿重复提交。',
        'We’re checking the illustration. Please don’t send another photo.',
      )
    : unresolved
      ? tr(
          '本次扫描的结果尚未确认，请勿重复提交。',
          'We’re checking the result. Please don’t send another photo.',
        )
      : tr(
          '连接中断。恢复联网后会自动核对本次扫描，请勿重复提交。',
          'Connection lost. We’ll check this scan when you’re back online. Please don’t send it again.',
        )
  const leaving = accepted
    ? tr(
        '可以先离开，返回取景器查看这次扫描。',
        'You can leave this screen. Return to Scanner to check the same scan.',
      )
    : tr(
        '尚未确认接收。返回取景器时会核对原提交，请勿重复拍摄。',
        'Receipt not confirmed. Return to Scanner to check this submission. Please don’t send it again.',
      )
  return (
    <Handheld
      english={english}
      title={english ? 'ANALYZING' : '分析中'}
      blocked={checking}
      secondary={
        <nav className={s.progress}>
          <StatusDisplay live className={s.estimate}>
            {english ? 'EST. PROGRESS' : '预计进度'}
            <strong>{estimate}</strong>
            {!checking && !hidden && !options && (
              <span>
                <i style={{ width: estimate }} />
              </span>
            )}
          </StatusDisplay>
        </nav>
      }
      primary={
        <button data-key="main" type="button" disabled>
          {english ? 'ANALYZING…' : '分析中…'}
        </button>
      }
    >
      <div
        className={
          (canLeave || (!checking && elapsed >= 15000)) && !options
            ? s.frozen + ' ' + w.resuming
            : s.frozen
        }
      >
        {url && <img src={url} style={{ objectPosition }} alt={english ? 'Frozen photo' : '定格照片'} />}
        {!checking && !hidden && !options && <div className={s.sweep} />}
        {guide && toggle && (
          <div hidden={options}>
            <Guide key={guide.id} english={english} guide={guide} toggle={toggle} />
          </div>
        )}
        {options ? (
          <section className={s.checking + ' ' + w.panel}>
            <div className={w.description} role={checking ? 'alert' : 'status'} tabIndex={0}>
              {checking && (
                <>
                  <h1>{title}</h1>
                  <p className={w.detail}>{detail}</p>
                </>
              )}
              <h1>{tr('分析时间较长', 'Taking a little longer')}</h1>
              {leaving}
            </div>
            <button type="button" className={w.keep} onClick={() => setMode('continue')}>
              {tr('继续等待', 'KEEP WAITING')}
            </button>
            <div className={w.exits}>
              <button type="button" onClick={() => navigate('dex', false)}>
                {tr('图鉴', 'Dex')}
              </button>
              <button type="button" onClick={() => navigate('profile', false)}>
                {tr('个人资料', 'Profile')}
              </button>
            </div>
          </section>
        ) : (
          <>
            {checking && (
              <section role="alert" className={s.checking} tabIndex={0}>
                <h1>{title}</h1>
                {detail}
              </section>
            )}
            {canLeave ? (
              <button
                type="button"
                className={w.options}
                onClick={() => setMode(guide && !guide.closed ? 'options' : 'auto')}
              >
                {tr('等待选项', 'Wait options')}
              </button>
            ) : (
              !checking &&
              elapsed >= 15000 && (
                <div role="status" className={w.hint}>
                  {elapsed >= 30000
                    ? tr('分析时间较长，请稍候。', 'Taking a little longer. Please wait.')
                    : tr('正在进一步分析…', 'Taking a closer look…')}
                </div>
              )
            )}
          </>
        )}
      </div>
    </Handheld>
  )
}
