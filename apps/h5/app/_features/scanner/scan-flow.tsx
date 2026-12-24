import { useEffect, useRef, useState } from 'react'
import { Analyzing, type Waiting, type ScanGuide } from './analyzing'
import { estimate, recallWait, rememberWait, forgetWait } from './scan-wait'
import {
  browserId,
  freeze,
  locateCapture,
  scanClient,
  type ScanOutcome,
  type ScannerState,
} from './scan-client'
import { firstPresentation } from '../../_lib/first-presentation'
import {
  collectionFlow,
  CollectionSaved,
  PendingCard,
  type CollectionView,
  useSavedNotice,
} from '../collection'
import { Recovery } from '../../_ui/recovery'
import { Handheld } from '../../_ui/handheld'
import { useScanBalance } from '../scan-balance'
import { Scanner, type Props } from './scanner'
import s from './scanner.module.css'

type View =
  | { kind: 'loading' }
  | { kind: 'unavailable'; retrying?: boolean }
  | { kind: 'ready'; state: ScannerState; failed: boolean; outcome?: ScanOutcome; dismiss: () => void }
  | Waiting
  | CollectionView

export function ScanFlow({
  playerId,
  signIn,
  Guide,
  ...props
}: Props & { playerId: string; signIn: () => void; Guide: ScanGuide }) {
  const { english } = props
  const [view, setView] = useState<View>({ kind: 'loading' })
  const balance = useScanBalance(playerId, view.kind === 'ready' ? view.state : undefined, signIn)
  const [saved, setSaved] = useSavedNotice(view.kind === 'ready', english)
  const [revision, retry] = useState(0)
  const capture = useRef<(video: HTMLVideoElement) => void>(() => {})
  const tr = (zh: string, en: string) => (english ? en : zh)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let collection: ReturnType<typeof collectionFlow>
    let client: Awaited<ReturnType<typeof scanClient>>
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('scan.' + playerId) : null
    let running = false
    let photo: Blob | undefined
    let timer: number | undefined
    let waiting = false
    let dirty = false
    let concealed = document.hidden
    let startedAt = Date.now()
    let submissionId = ''
    let confirmed = false
    let retryOnConnect = false
    let progress: number = estimate.queued
    function showWait(details: Omit<Waiting, 'startedAt' | 'accepted' | 'kind' | 'progress' | 'photo'>) {
      if (signal.aborted || concealed) return
      show({
        kind: 'waiting',
        photo,
        accepted: confirmed,
        startedAt,
        progress: progress + '%',
        ...details,
      })
    }
    function restoreWait(id: string, fallback: number) {
      const prior = recallWait(
        client.waitKey(id),
        submissionId === id ? Math.min(startedAt, fallback) : fallback,
      )
      if (submissionId !== id) progress = estimate.queued
      submissionId = id
      startedAt = prior.startedAt
      progress = Math.max(progress, prior.progress)
    }
    function advance(value: number) {
      if (value <= progress) return
      progress = value
      rememberWait(client.waitKey(submissionId), { startedAt, progress })
    }
    function show(next: View) {
      if (!signal.aborted && !concealed) setView(next)
    }
    function interrupted(error: unknown) {
      if (signal.aborted) return
      const code = (error as { code?: string })?.code
      if (code === 'unauthorized' || code === 'forbidden') return signIn()
      if (!waiting) {
        retryOnConnect = true
        return show({ kind: 'unavailable' })
      }
      showWait({ checking: true })
      timer = window.setTimeout(() => void refresh(), 3000)
    }
    let generation = 0
    let presented: CollectionView['kind'] | undefined
    let displayedCard: string | undefined
    function announceDiscard(id: string, phase: 'pending' | 'check') {
      const message = ['discard', phase, id, submissionId].join('.')
      if (channel && !signal.aborted) channel.postMessage(message)
      else {
        try {
          localStorage.setItem('scan-change', message)
          localStorage.removeItem('scan-change')
        } catch {
          /* Foreground restoration always checks the server. */
        }
      }
    }
    let guideShown = false
    let fresh = false
    async function follow(id: string, version: number) {
      const stale = () => signal.aborted || concealed || version !== generation
      if (stale()) return
      function handleProgressError(error: unknown) {
        if (stale()) return
        if ((error as { code?: string })?.code === 'not_found') {
          timer = window.setTimeout(() => void refresh(), 300)
        } else interrupted(error)
      }
      const state = await client.progress(id).catch((error) => {
        handleProgressError(error)
      })
      if (!state || stale() || !navigator.onLine) return
      if (['outside', 'paused', 'unconfirmed', 'failed'].includes(state.stage)) {
        await refresh()
        return
      }
      if (state.stage === 'identified' && state.identification) {
        if (state.drawing === 'ready' && state.cardId && photo && (!fresh || guideShown)) {
          displayedCard = state.cardId
          const fetchedAt = performance.now()
          const result = await Promise.all([
            client.pendingCard(id, state.cardId),
            client.illustration(id),
          ]).catch(handleProgressError)
          if (!result || stale()) return
          const [card, art] = result
          presented = 'pending'
          forgetWait(client.waitKey(submissionId))
          show(
            collection.pending({
              kind: 'pending',
              art,
              slot: { id, instanceId: client.session.instanceId },
              card,
              identification: state.identification,
              fetchedAt,
            }),
          )
          return
        }
        if (state.drawing === 'unknown') {
          showWait({ checking: true, verifyingArt: true })
          timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 3000)
          return
        }
        // Keep the existing speech and its open/closed state between drawing polls.
        if (guideShown) {
          timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 1200)
          return
        }
        const autoplay = await firstPresentation(id)
        if (stale()) return
        guideShown = true
        advance(autoplay ? estimate.guide : estimate.closed)
        showWait({
          checking: !navigator.onLine,
          guide: { id, closed: !autoplay, identification: state.identification },
          toggle() {
            advance(estimate.closed)
            setView((current) =>
              current.kind === 'waiting' && current.guide?.id === id
                ? {
                    ...current,
                    progress: progress + '%',
                    guide: { ...current.guide, closed: !current.guide.closed },
                  }
                : current,
            )
          },
        })
        timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 1200)
        return
      }
      const unresolved = state.stage === 'unknown'
      if (state.stage === 'identifying') advance(estimate.identifying)
      showWait({ checking: unresolved, unresolved })
      timer = window.setTimeout(
        () => void follow(id, version).catch(interrupted),
        unresolved ? 3000 : 1200,
      )
    }
    function accepted(id: string, submitted = false) {
      fresh = submitted
      const version = ++generation
      guideShown = false
      confirmed = true
      showWait({ checking: !navigator.onLine })
      if (!signal.aborted && !concealed && navigator.onLine)
        timer = window.setTimeout(() => void follow(id, version).catch(interrupted), 400)
    }
    async function load(failed = false): Promise<void> {
      const state = await client.current()
      if (state.active) {
        waiting = true
        confirmed = true
        const age = Date.parse(state.serverTime) - Date.parse(state.active.receivedAt)
        restoreWait(
          state.active.submissionId,
          Date.now() - (Number.isFinite(age) ? Math.max(0, age) : 0),
        )
        try {
          photo = await client.restore(state.active.id)
        } catch (error) {
          // A terminal result can revoke the photo between these two reads.
          if ((error as { code?: string })?.code !== 'not_found') throw error
          const latest = await client.current()
          if (latest.active?.id === state.active.id) throw error
          return load()
        }
        accepted(state.active.id)
      } else {
        forgetWait(client.waitKey(submissionId))
        submissionId = ''
        confirmed = false
        photo = undefined
        waiting = false
        // Extra scans expire at the player's midnight even with the camera still open.
        // An older API may still serve the previous scanner contract during rollout.
        const now = state.serverTime ? Date.parse(state.serverTime) : Date.now()
        const midnight = Date.parse(state.resetAt)
        const reset =
          state.restriction === 'budget'
            ? Math.min(midnight, new Date(now).setUTCHours(24, 0, 0, 0))
            : midnight
        const nextCheck = state.nextDeadline ? Math.min(reset, Date.parse(state.nextDeadline)) : reset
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
        if (retryOnConnect) show({ kind: 'unavailable', retrying: true })
        retryOnConnect = false
        client ??= await scanClient(playerId, await browserId(), signal)
        collection ??= collectionFlow(client.session, {
          active: () => !signal.aborted && !concealed,
          signIn,
          announceDiscard,
          collected: () => channel?.postMessage('collected'),
          restart(reason) {
            if (signal.aborted) return
            if (reason === 'discarded') show({ kind: 'loading' })
            retry((n) => n + 1)
          },
          celebrate(view) {
            presented = view.kind
            show(view)
          },
          saved: setSaved,
        })
        await collection.recover()
        if (presented === 'celebrate') return
        const pending = client.pendingId()
        if (pending) {
          waiting = true
          restoreWait(pending, Date.now())
        }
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
        setSaved(undefined)
        startedAt = Date.now()
        progress = estimate.queued
        const frame = freeze(video)
        const locate = locateCapture(startedAt)
        photo = await frame
        waiting = true
        showWait({ checking: !navigator.onLine })
        submissionId = await client.upload(photo, startedAt, locate)
        await receive(false)
      } catch (error) {
        if (!submissionId && !signal.aborted && navigator.onLine) {
          // No submission exists yet. Recheck the slot, never re-upload a frame.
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
      if (!waiting || presented || concealed) return
      generation++
      clearTimeout(timer)
      showWait({ checking: true })
    }
    const online = () => {
      // A hidden photo must be restored through a fresh session and slot read.
      if (concealed) return visibility()
      if ((waiting || retryOnConnect) && !presented) void refresh()
    }
    // Hide matching private content as soon as confirmation is sent. The
    // initiating tab can disappear without delivering its final message.
    function otherDiscard(message: unknown) {
      if (presented === 'celebrate' || typeof message !== 'string' || !message.startsWith('discard.'))
        return false
      const [, phase, id, submission] = message.split('.')
      // A recovering tab can already have the photo but not yet the card ID.
      if (!id || (id !== displayedCard && (!submissionId || submissionId !== submission))) return true
      generation++
      photo = undefined
      concealed = true
      setView({ kind: 'loading' })
      clearTimeout(timer)
      const pending = phase === 'pending'
      if (pending)
        timer = window.setTimeout(async () => {
          // If the sender closed, check once for an already committed result.
          // Keep the card hidden for the write timeout if still undecided.
          timer = window.setTimeout(() => retry((n) => n + 1), 20000)
          const settled = await collection.settled(id).catch(() => false)
          if (!signal.aborted && settled) retry((n) => n + 1)
        }, 1000)
      else retry((n) => n + 1)
      return true
    }
    const discardedElsewhere = (event: StorageEvent) => {
      if (event.key === 'scan-change') otherDiscard(event.newValue)
    }
    window.addEventListener('storage', discardedElsewhere)
    if (channel)
      channel.onmessage = (event) => {
        if (presented === 'celebrate' || otherDiscard(event.data)) return
        if (event.data === 'collected' && presented && !collection.submitting && waiting) {
          retry((n) => n + 1)
          return
        }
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
      window.removeEventListener('storage', discardedElsewhere)
      clearTimeout(timer)
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [playerId, revision, signIn])
  if (view.kind === 'celebrate')
    return (
      <CollectionSaved
        playerId={playerId}
        cardId={view.id}
        signIn={signIn}
        english={english}
        receipt={view.receipt}
        art={view.art}
        done={() => {
          setView({ kind: 'loading' })
          retry((n) => n + 1)
        }}
      />
    )
  if (view.kind === 'pending')
    return (
      <PendingCard
        playerId={playerId}
        signIn={signIn}
        key={view.slot.id}
        english={english}
        view={view}
        dex={() => props.navigate('dex', true)}
        scan={() => retry((n) => n + 1)}
      />
    )
  if (view.kind === 'ready')
    return (
      <Scanner
        {...props}
        playerId={playerId}
        signIn={signIn}
        stateInfo={balance ? { ...view.state, ...balance } : view.state}
        saved={saved}
        outcome={view.outcome}
        dismiss={view.dismiss}
        failed={view.failed}
        capture={(video) => capture.current(video)}
      />
    )
  if (view.kind === 'waiting')
    return <Analyzing Guide={Guide} english={english} navigate={props.navigate} {...view} />
  if (view.kind === 'unavailable')
    return (
      <Recovery
        kind="scan"
        english={english}
        busy={view.retrying}
        retry={() => {
          setView({ kind: 'unavailable', retrying: true })
          retry((n) => n + 1)
        }}
      />
    )
  return (
    <Handheld
      english={english}
      title={tr('扫描器', 'SCANNER')}
      primary={
        <button data-key="main" type="button" disabled>
          {tr('请稍候', 'PLEASE WAIT')}
        </button>
      }
    >
      <p className={s.prompt} role="status">
        {tr('正在核对扫描…', 'Checking your scan…')}
      </p>
    </Handheld>
  )
}
