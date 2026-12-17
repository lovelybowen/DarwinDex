import { useEffect, useRef, useState } from 'react'
import { browserId, freeze, scanClient, type ScannerState } from './scan-client'
import { Handheld } from './handheld'
import { Scanner, type Props } from './scanner'
import { objectPosition } from './camera'
import s from './scanner.module.css'

type View =
  | { kind: 'loading' | 'unavailable' }
  | { kind: 'ready'; state: ScannerState; failed: boolean }
  | { kind: 'waiting'; photo?: Blob; checking: boolean }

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
      show({ kind: 'waiting', photo, checking: true })
      timer = window.setTimeout(() => void refresh(), 3000)
    }
    async function load(failed = false) {
      const state = await client.current()
      if (state.active) {
        waiting = true
        photo = await client.restore(state.active.id)
        show({ kind: 'waiting', photo, checking: !navigator.onLine })
      } else {
        photo = undefined
        waiting = false
        if (state.restriction === 'exhausted') {
          timer = window.setTimeout(
            () => void refresh(),
            Math.max(1000, Date.parse(state.resetAt) - Date.now()),
          )
        }
        show({ kind: 'ready', state, failed })
      }
    }
    async function receive(recover: boolean) {
      try {
        const receipt = await client.confirm(recover)
        if (signal.aborted) return
        if (receipt) channel?.postMessage('accepted')
        if (receipt && photo) {
          waiting = true
          show({ kind: 'waiting', photo, checking: !navigator.onLine })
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
      if (waiting) show({ kind: 'waiting', photo, checking: true })
    }
    const online = () => {
      if (waiting) void refresh()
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
  if (view.kind === 'ready')
    return (
      <Scanner
        {...props}
        stateInfo={view.state}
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

function Analyzing({ english, photo, checking }: { english: boolean; photo?: Blob; checking: boolean }) {
  const estimate = '12%'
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
            {!checking && (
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
            {english
              ? 'Connection lost. We’ll check this scan when you’re back online. Please don’t send it again.'
              : '连接中断。恢复联网后会自动核对本次扫描，请勿重复提交。'}
          </section>
        ) : (
          <div className={s.sweep} />
        )}
      </div>
    </Handheld>
  )
}
