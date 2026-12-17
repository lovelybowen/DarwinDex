import { prefersChinese } from '@darwindex/design/language'
import { useEffect, useRef, useState } from 'react'
import { Guide, type GuideData } from './guide'
import {
  browserId,
  firstGuide,
  freeze,
  scanClient,
  type ScanOutcome,
  type ScannerState,
} from './scan-client'
import { PendingCard, type PendingView } from './pending-card'
import { Handheld } from './handheld'
import { Scanner, type Props } from './scanner'
import { objectPosition } from './camera'
import s from './scanner.module.css'

type Waiting = {
  kind: 'waiting'
  photo?: Blob
  checking: boolean
  verifyingArt?: boolean
  progress?: string
  guide?: GuideData
  toggle?: () => void
}

type View =
  | { kind: 'loading' | 'unavailable' }
  | { kind: 'ready'; state: ScannerState; failed: boolean; outcome?: ScanOutcome; dismiss: () => void }
  | Waiting
  | PendingView

export function ScanFlow(props: Props & { playerId: string; signIn: () => void }) {
  const { playerId, english, signIn } = props
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [revision, retry] = useState(0)
  const capture = useRef<(video: HTMLVideoElement) => void>(() => {})
  const tr = (zh: string, en: string) => (english ? en : zh)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let client: ReturnType<typeof scanClient>
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    let running = false
    let photo: Blob | undefined
    let timer: number | undefined
    let waiting = false
    let dirty = false
    let concealed = document.hidden
    function show(next: View) {
      if (!signal.aborted && !concealed) setView(next)
    }
    function interrupted(error: unknown) {
      if (signal.aborted) return
      const code = (error as { code?: string })?.code
      if (code === 'unauthorized' || code === 'forbidden') return signIn()
      if (!waiting) return show({ kind: 'unavailable' })
      show({ kind: 'waiting', photo, checking: true, progress })
      timer = window.setTimeout(() => void refresh(), 3000)
    }
    let generation = 0
    let presented = false
    let guideShown = false
    let fresh = false
    let progress: string | undefined
    async function follow(id: string, version: number) {
      const stale = () => signal.aborted || concealed || version !== generation
      if (stale()) return
      const state = await client.progress(id).catch((error) => {
        if (!stale()) interrupted(error)
      })
      if (!state || stale() || !navigator.onLine) return
      if (state.stage === 'outside' || state.stage === 'paused' || state.stage === 'unconfirmed') {
        await refresh()
        return
      }
      if (state.stage === 'identified' && state.identification) {
        if (state.drawing === 'ready' && state.cardId && photo && (!fresh || guideShown)) {
          const fetchedAt = performance.now()
          const result = await Promise.all([
            client.pendingCard(id, state.cardId),
            client.illustration(id),
          ]).catch((error) => {
            if (!stale()) interrupted(error)
          })
          if (!result || stale()) return
          const [card, art] = result
          presented = true
          show({
            kind: 'pending',
            id,
            art,
            photo,
            card,
            identification: state.identification,
            fetchedAt,
          })
          return
        }
        if (state.drawing === 'unknown') {
          show({
            kind: 'waiting',
            photo,
            checking: true,
            verifyingArt: true,
            progress: progress ?? '78%',
          })
          timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 3000)
          return
        }
        // Keep the existing speech and its open/closed state between drawing polls.
        if (guideShown) {
          timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 1200)
          return
        }
        const autoplay = await firstGuide(id)
        if (stale()) return
        guideShown = true
        progress = autoplay ? '78%' : '83%'
        show({
          kind: 'waiting',
          photo,
          checking: !navigator.onLine,
          progress,
          guide: { id, closed: !autoplay, identification: state.identification },
          toggle() {
            progress = '83%'
            setView((current) =>
              current.kind === 'waiting' && current.guide?.id === id
                ? { ...current, progress, guide: { ...current.guide, closed: !current.guide.closed } }
                : current,
            )
          },
        })
        timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 1200)
        return
      }
      progress = state.stage === 'queued' ? '12%' : '38%'
      show({ kind: 'waiting', photo, checking: state.stage === 'unknown', progress })
      if (state.stage === 'queued' || state.stage === 'identifying')
        timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 1200)
    }
    function accepted(id: string, submitted = false) {
      fresh = submitted
      const version = ++generation
      guideShown = false
      progress = undefined
      show({ kind: 'waiting', photo, checking: !navigator.onLine, progress })
      if (!signal.aborted && !concealed && navigator.onLine)
        timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 400)
    }
    async function load(failed = false): Promise<void> {
      const state = await client.current()
      if (state.active) {
        waiting = true
        try {
          photo = await client.restore(state.active.id)
        } catch (error) {
          // A terminal result can revoke the photo between these two reads.
          if ((error as { code?: string })?.code !== 'not_found') throw error
          const latest = await client.current()
          if (latest.resultId !== state.active.id) throw error
          return load()
        }
        accepted(state.active.id)
      } else {
        photo = undefined
        waiting = false
        // Extra scans expire at the player's midnight even with the camera still open.
        // An older API may still serve the previous scanner contract during rollout.
        const now = state.serverTime ? Date.parse(state.serverTime) : Date.now()
        const midnight = Date.parse(state.resetAt)
        const nextCheck =
          state.restriction === 'budget'
            ? Math.min(midnight, new Date(now).setUTCHours(24, 0, 0, 0))
            : midnight
        if (Number.isFinite(nextCheck))
          timer = window.setTimeout(() => void refresh(), Math.max(1000, nextCheck - now))
        const outcome = state.resultId ? await client.outcome(state.resultId) : undefined
        function dismiss() {
          if (!outcome || signal.aborted) return
          client.dismiss(outcome.id)
          channel?.postMessage('dismissed')
          show({ kind: 'loading' })
          if (running) dirty = true
          else void refresh()
        }
        show({ kind: 'ready', state, failed, outcome, dismiss })
      }
    }
    async function receive(recover: boolean) {
      try {
        const receipt = await client.confirm(recover)
        if (signal.aborted) return
        if (receipt) channel?.postMessage('accepted')
        if (receipt && photo) {
          waiting = true
          accepted(receipt.id, !recover)
          return
        }
      } catch (error) {
        const code = (error as { code?: string })?.code
        if (code === 'invalid_upload' || code === 'invalid_request' || code === 'conflict')
          return load(true)
        if (code && ['occupied', 'budget', 'paused', 'exhausted'].includes(code)) return load()
        throw error
      }
      await load()
    }
    function finish() {
      running = false
      if (dirty && !waiting) void refresh()
    }
    async function refresh() {
      dirty = false
      if (running || signal.aborted) return
      running = true
      clearTimeout(timer)
      try {
        client ??= scanClient(playerId, await browserId(), signal)
        waiting ||= client.hasPending()
        await receive(true)
      } catch (error) {
        interrupted(error)
      } finally {
        finish()
      }
    }
    capture.current = async (video) => {
      if (running || signal.aborted || !navigator.onLine) return
      running = true
      clearTimeout(timer)
      try {
        photo = await freeze(video)
        show({ kind: 'waiting', photo, checking: false })
        await client.upload(photo)
        waiting = true
        await receive(false)
      } catch (error) {
        if (!waiting && !signal.aborted) {
          photo = undefined
          try {
            await load(true)
          } catch (e) {
            interrupted(e)
          }
        } else interrupted(error)
      } finally {
        finish()
      }
    }
    // Keep in-flight receipt handling, but never redisplay a cached photo on return.
    // The fresh effect checks the session and current slot before restoring anything.
    const visibility = () => {
      if (document.hidden) {
        concealed = true
        setView({ kind: 'loading' })
      } else if (concealed) {
        retry((n) => n + 1)
      }
    }
    document.addEventListener('visibilitychange', visibility)
    const offline = () => {
      if (!waiting || presented) return
      generation++
      clearTimeout(timer)
      show({ kind: 'waiting', photo, checking: true, progress })
    }
    const online = () => {
      if (waiting && !presented) void refresh()
    }
    if (channel)
      channel.onmessage = () => {
        if (waiting) return
        if (running) dirty = true
        else void refresh()
      }
    void refresh()
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      controller.abort()
      channel?.close()
      clearTimeout(timer)
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [playerId, revision, signIn])
  if (view.kind === 'pending') return <PendingCard key={view.id} english={english} view={view} />
  if (view.kind === 'ready')
    return (
      <Scanner
        {...props}
        stateInfo={view.state}
        outcome={view.outcome}
        dismiss={view.dismiss}
        failed={view.failed}
        capture={(video) => capture.current(video)}
      />
    )
  if (view.kind === 'waiting') return <Analyzing english={english} {...view} />
  const failed = view.kind === 'unavailable'
  return (
    <Handheld
      english={english}
      title={tr('取景器', 'SCANNER')}
      blocked={failed}
      primary={
        <button data-key="main" type="button" disabled={!failed} onClick={() => retry((n) => n + 1)}>
          {failed ? tr('重试', 'TRY AGAIN') : tr('请稍候', 'PLEASE WAIT')}
        </button>
      }
    >
      <p className={s.prompt} role="status">
        {failed
          ? tr('暂时无法核对扫描，请联网后重试。', 'Can’t check your scan. Reconnect and retry.')
          : tr('正在核对扫描…', 'Checking your scan…')}
      </p>
    </Handheld>
  )
}

function Analyzing({
  english: initialEnglish,
  photo,
  checking,
  verifyingArt,
  guide,
  toggle,
  progress,
}: Waiting & { english: boolean }) {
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
  return (
    <Handheld
      english={english}
      title={english ? 'ANALYZING' : '分析中'}
      blocked={checking}
      secondary={
        <nav className={s.progress}>
          <div className={s.display} role="status">
            {english ? 'EST. PROGRESS' : '预计进度'}
            <strong>{estimate}</strong>
            {!checking && !hidden && (
              <span>
                <i style={{ width: estimate }} />
              </span>
            )}
          </div>
        </nav>
      }
      primary={
        <button data-key="main" type="button" disabled>
          {english ? 'ANALYZING…' : '分析中…'}
        </button>
      }
    >
      <div className={s.frozen}>
        {url && <img src={url} style={{ objectPosition }} alt={english ? 'Frozen photo' : '定格照片'} />}
        {checking ? (
          <section role="alert" className={s.checking} tabIndex={0}>
            <h1>{english ? 'Checking your scan' : '正在核对扫描'}</h1>
            {verifyingArt
              ? english
                ? 'We’re checking the illustration. Please don’t send another photo.'
                : '正在核对插画，请勿重复提交。'
              : english
                ? 'Connection lost. We’ll check this scan when you’re back online. Please don’t send it again.'
                : '连接中断。恢复联网后会自动核对本次扫描，请勿重复提交。'}
          </section>
        ) : (
          <>
            {!hidden && <div className={s.sweep} />}
            {guide && toggle && <Guide key={guide.id} english={english} guide={guide} toggle={toggle} />}
          </>
        )}
      </div>
    </Handheld>
  )
}
