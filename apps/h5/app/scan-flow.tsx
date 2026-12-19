import { useEffect, useRef, useState } from 'react'
import type { GuideData } from './_features/cards'
import { Analyzing } from './analyzing'
import { estimate, recallWait, rememberWait, forgetWait } from './scan-wait'
import {
  browserId,
  firstPresentation,
  freeze,
  locateCapture,
  scanClient,
  type ScanOutcome,
  type ScannerState,
} from './scan-client'
import { CollectionSaved } from './collection-saved'
import type { CardAction, Decision, Receipt } from './collection-client'
import { PendingCard, type PendingView } from './pending-card'
import { Handheld } from './_ui/handheld'
import { Scanner, type Props } from './scanner'
import s from './scanner.module.css'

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

type View =
  | { kind: 'loading' | 'unavailable' }
  | { kind: 'ready'; state: ScannerState; failed: boolean; outcome?: ScanOutcome; dismiss: () => void }
  | Waiting
  | (PendingView & {
      decide: (action: CardAction) => Promise<number | void>
      check: () => Promise<number | null>
    })
  | { kind: 'celebrate'; receipt: Receipt; art: Blob }

export function ScanFlow(props: Props & { playerId: string; signIn: () => void }) {
  const { playerId, english, signIn } = props
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [saved, setSaved] = useState<Receipt>()
  useEffect(() => {
    if (!saved || view.kind !== 'ready') return
    const timer = setTimeout(() => setSaved(undefined), 4000)
    return () => clearTimeout(timer)
  }, [saved, view.kind])
  const [revision, retry] = useState(0)
  const capture = useRef<(video: HTMLVideoElement) => void>(() => {})
  const tr = (zh: string, en: string) => (english ? en : zh)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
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
    let presented = false
    let submitting = false
    let celebrating = false
    async function collected(decision: Decision, illustration?: Blob) {
      if (!decision.receipt || signal.aborted || concealed) return false
      const { receipt, id } = decision
      if (decision.original && receipt.method === 'manual') {
        const celebrate = receipt.firstXp > 0 || receipt.levelUp
        const art = celebrate ? (illustration ?? (await client.collection.art(id))) : undefined
        if (signal.aborted || concealed) return false
        if (await firstPresentation('collection.' + id)) {
          if (signal.aborted || concealed) return false
          client.collection.clear(id)
          if (art) {
            presented = true
            celebrating = true
            show({ kind: 'celebrate', receipt, art })
            return true
          }
          setSaved(receipt)
        }
      }
      client.collection.clear(id)
      return false
    }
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
    function leaveDiscarded(id: string) {
      client.collection.clear(id)
      announceDiscard(id, 'check')
      show({ kind: 'loading' })
      retry((n) => n + 1)
    }
    async function decideCard(id: string, art: Blob, action: CardAction) {
      if (submitting || signal.aborted || concealed) return
      submitting = true
      if (action === 'discard') announceDiscard(id, 'pending')
      try {
        const decision = await client.collection.decide(id, action)
        if (action === 'discard' && (signal.aborted || concealed || decision.status !== 'discarded'))
          announceDiscard(id, 'check')
        if (signal.aborted || concealed) return
        if (decision.status === 'discarded') return leaveDiscarded(id)
        if (!decision.receipt) throw new Error('Missing collection receipt')
        if (action === 'discard' || decision.receipt.method === 'automatic') {
          client.collection.clear(id)
          return decision.currentCopies ?? decision.receipt.copies
        }
        channel?.postMessage('collected')
        if (!(await collected(decision, art))) retry((n) => n + 1)
      } catch (error) {
        if (action === 'discard' && !signal.aborted) announceDiscard(id, 'check')
        const code = (error as { code?: string })?.code
        if (code === 'forbidden' || code === 'unauthorized') return signIn()
        throw error
      } finally {
        submitting = false
      }
    }
    async function checkCard(id: string, art: Blob) {
      try {
        const decision = await client.collection.atDeadline(id)
        if (signal.aborted || concealed) return null
        if (decision.status === 'discarded') {
          leaveDiscarded(id)
          return null
        }
        if (!decision.receipt) return null
        if (decision.original && (await collected(decision, art))) return null
        return decision.currentCopies ?? decision.receipt.copies
      } catch (error) {
        const code = (error as { code?: string })?.code
        if (code === 'forbidden' || code === 'unauthorized') signIn()
        else if (code === 'not_found' && !signal.aborted) retry((n) => n + 1)
        return null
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
          presented = true
          forgetWait(client.waitKey(submissionId))
          show({
            kind: 'pending',
            decide: (action) => decideCard(card.id, art, action),
            check: () => checkCard(card.id, art),
            art,
            slot: { id, instanceId: client.instanceId },
            card,
            identification: state.identification,
            fetchedAt,
          })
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
        retryOnConnect = false
        client ??= await scanClient(playerId, await browserId(), signal)
        const decision = await client.collection.recover()
        if (decision?.status === 'discarded') {
          client.collection.clear(decision.id)
          announceDiscard(decision.id, 'check')
        }
        if (decision?.receipt && (await collected(decision))) return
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
      if (celebrating || typeof message !== 'string' || !message.startsWith('discard.')) return false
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
          const decision = await client.collection.atDeadline(id).catch(() => undefined)
          if (!signal.aborted && decision && decision.status !== 'pending') retry((n) => n + 1)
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
        if (celebrating || otherDiscard(event.data)) return
        if (event.data === 'collected' && presented && !submitting && waiting) {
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
        english={english}
        receipt={view.receipt}
        art={view.art}
        done={() => retry((n) => n + 1)}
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
        decide={view.decide}
        check={view.check}
        dex={() => props.navigate('dex', true)}
        scan={() => retry((n) => n + 1)}
      />
    )
  if (view.kind === 'ready')
    return (
      <Scanner
        {...props}
        stateInfo={view.state}
        saved={saved}
        outcome={view.outcome}
        dismiss={view.dismiss}
        failed={view.failed}
        capture={(video) => capture.current(video)}
      />
    )
  if (view.kind === 'waiting') return <Analyzing english={english} navigate={props.navigate} {...view} />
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
