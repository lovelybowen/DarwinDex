import { collectionClient } from './collection-client'
import { estimate, forgetWait, rememberWait } from './scan-wait'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'

export type ScanOutcome = components['schemas']['ScanOutcome']
export type ScannerState = components['schemas']['ScannerState']
type Submission = components['schemas']['Upload'] & { instanceId: string }

// IndexedDB serializes the initial upgrade across tabs, including browsers without Web Locks.
// Only this random identifier is shared. No session, image or signed URL is stored here.
export function browserId() {
  return new Promise<string>((resolve, reject) => {
    const open = indexedDB.open('darwindex.browser', 1)
    open.onupgradeneeded = () => {
      open.result.createObjectStore('instance').add(crypto.randomUUID(), 'id')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const read = db.transaction('instance').objectStore('instance').get('id')
      read.onsuccess = () => resolve(read.result)
      read.onerror = () => reject(read.error)
      db.close()
    }
  })
}

// Start only on SCAN. Take a fresh fix if available when the upload finishes.
// Neither the permission prompt nor a late callback can hold up submission.
export function locateCapture(startedAt: number) {
  let point: components['schemas']['DiscoveryPoint'] | undefined
  const timeout = 5000
  try {
    navigator.geolocation?.getCurrentPosition(
      ({ coords, timestamp }) => {
        if (!(
          timestamp >= startedAt &&
          timestamp <= startedAt + timeout &&
          Date.now() <= startedAt + timeout
        ))
          return
        const { latitude, longitude } = coords
        if (
          Number.isFinite(latitude) &&
          Math.abs(latitude) <= 90 &&
          Number.isFinite(longitude) &&
          Math.abs(longitude) <= 180
        )
          point = { latitude, longitude }
      },
      () => {},
      { maximumAge: 0, timeout },
    )
  } catch {
    // A disabled browser API is equivalent to declining.
  }
  return () => point
}

export function freeze(video: HTMLVideoElement) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 2560 / Math.max(video.videoWidth, video.videoHeight))
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx || !canvas.width || !canvas.height || video.readyState < 2) throw new Error('No frame')
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob && blob.type === 'image/jpeg' && blob.size <= 8388608) resolve(blob)
        else reject(new Error('Invalid frame'))
      },
      'image/jpeg',
      0.9,
    ),
  )
}

async function digestHex(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function scanClient(playerId: string, instanceId: string, lifetime: AbortSignal) {
  const api = createFetch<paths>({
    baseUrl: process.env.NEXT_PUBLIC_API_URL,
    credentials: 'include',
    cache: 'no-store',
  })
  const header = { 'x-player-id': playerId }
  const signal = () => AbortSignal.any([lifetime, AbortSignal.timeout(20000)])
  const key = 'submission.' + playerId + '.' + instanceId

  const scope = await digestHex(new TextEncoder().encode(key).buffer)
  const waitKey = (submissionId: string) =>
    submissionId ? 'scan-wait.' + scope + '.' + submissionId : ''
  async function current() {
    const { data, error } = await api.GET('/v1/player/scanner', {
      params: { header, query: { instanceId } },
      signal: signal(),
    })
    if (error) throw error
    return data
  }
  // The marker contains no player id, species, photo or balance.
  const outcomeKey = 'scan-result.' + scope
  let lastDismissed: string | undefined
  function dismiss(id: string) {
    lastDismissed = id
    try {
      localStorage.setItem(outcomeKey, id)
    } catch {
      // Allow retaking a photo even when persistent storage is unavailable.
    }
  }
  async function outcome(id: string) {
    if (lastDismissed === id) return
    try {
      if (localStorage.getItem(outcomeKey) === id) return
    } catch {
      // The current view can still show the authoritative result.
    }
    const { data, error } = await api.GET('/v1/player/observations/{id}/result', {
      params: { header, query: { instanceId }, path: { id } },
      signal: signal(),
    })
    if (error) throw error
    if (data.id !== id) throw new Error('Unexpected result')
    return data
  }
  async function progress(id: string) {
    const { data, error } = await api.GET('/v1/player/observations/{id}', {
      params: { header, query: { instanceId }, path: { id } },
      signal: signal(),
    })
    if (error) throw error
    if (data.id !== id) throw new Error('Unexpected observation')
    return data
  }
  async function restore(id: string) {
    const { data, error } = await api.GET('/v1/player/observations/{id}/photo', {
      params: { header, query: { instanceId }, path: { id } },
      signal: signal(),
      parseAs: 'blob',
    })
    if (error) throw error
    return data
  }
  async function pendingCard(id: string, cardId: string) {
    const { data, error } = await api.GET('/v1/player/observations/{id}/card', {
      params: { header, query: { instanceId }, path: { id } },
      signal: signal(),
    })
    if (error) throw error
    if (data.id !== cardId) throw new Error('Unexpected card')
    return data
  }
  async function illustration(id: string) {
    const { data, error } = await api.GET('/v1/player/observations/{id}/illustration', {
      params: { header, query: { instanceId }, path: { id } },
      signal: signal(),
      parseAs: 'blob',
    })
    if (error) throw error
    const url = URL.createObjectURL(data)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024)
        throw new Error('Unreadable illustration')
    } finally {
      URL.revokeObjectURL(url)
    }
    return data
  }
  let capture: { submissionId: string; discovery: components['schemas']['DiscoveryPoint'] } | undefined
  async function upload(photo: Blob, startedAt: number, locate: ReturnType<typeof locateCapture>) {
    const sha256 = await digestHex(await photo.arrayBuffer())
    const body = { submissionId: crypto.randomUUID(), sha256, bytes: photo.size }
    const ticket = await api.POST('/v1/player/uploads', { params: { header }, body, signal: signal() })
    if (ticket.error) throw ticket.error
    const put = await fetch(ticket.data.putUrl, {
      method: 'PUT',
      body: photo,
      signal: signal(),
      referrerPolicy: 'no-referrer',
    })
    if (!put.ok) throw new Error('Upload failed')
    lifetime.throwIfAborted()
    const discovery = locate()
    capture = discovery ? { submissionId: body.submissionId, discovery } : undefined
    // Persist only the reference to an already uploaded object, never an offline photo.
    sessionStorage.setItem(key, JSON.stringify({ ...body, instanceId }))
    rememberWait(waitKey(body.submissionId), { startedAt, progress: estimate.queued })
    return body.submissionId
  }

  async function confirm(checkFirst: boolean) {
    const pending = sessionStorage.getItem(key)
    if (!pending) return
    const body: Submission = JSON.parse(pending)
    if (checkFirst) {
      const { data, error } = await api.GET('/v1/player/submissions/{id}', {
        params: { header, path: { id: body.submissionId } },
        signal: signal(),
      })
      if (data) {
        capture = undefined
        sessionStorage.removeItem(key)
        return data
      }
      if (error.code !== 'not_found') throw error
    }
    const { data, error, response } = await api.POST('/v1/player/observations', {
      params: { header },
      body: {
        ...body,
        discovery: capture?.submissionId === body.submissionId ? capture.discovery : undefined,
      },
      signal: signal(),
    })
    if (error && ![400, 409, 422].includes(response.status)) throw error
    capture = undefined
    sessionStorage.removeItem(key)
    if (error) {
      forgetWait(waitKey(body.submissionId))
      throw error
    }
    return data
  }
  return {
    instanceId,
    collection: collectionClient(api, header, instanceId, scope, signal),
    current,
    waitKey,
    outcome,
    dismiss,
    progress,
    restore,
    illustration,
    pendingCard,
    upload,
    confirm,
    pendingId() {
      const pending = sessionStorage.getItem(key)
      return pending ? (JSON.parse(pending) as Submission).submissionId : undefined
    },
  }
}

// A single read/write transaction serializes once-only feedback across tabs.
// The marker contains no guide, image, credential or other player content.
export function firstPresentation(id: string) {
  return new Promise<boolean>((resolve) => {
    const open = indexedDB.open('darwindex.guides', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('shown')
    open.onerror = () => resolve(false)
    open.onsuccess = () => {
      const db = open.result
      const transaction = db.transaction('shown', 'readwrite')
      transaction.objectStore('shown').add(true, id)
      transaction.oncomplete = () => resolve(true)
      transaction.onabort = () => resolve(false)
      db.close()
    }
  })
}
