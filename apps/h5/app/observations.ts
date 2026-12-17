import { createClient } from '@supabase/supabase-js'
import createFetch from 'openapi-fetch'
import type { components, paths } from '@darwindex/contracts/player'

export type Discovery = components['schemas']['Discovery']
export type Preview = { url: string; photo: Blob; submissionId: string }

export async function preview(file: File): Promise<Preview> {
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2560 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No canvas')
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const photo = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), 'image/jpeg', 0.9),
    )
    if (photo.size > 8388608) throw new Error('Oversize')
    return { photo, url: URL.createObjectURL(photo), submissionId: crypto.randomUUID() }
  } finally {
    URL.revokeObjectURL(image.src)
  }
}

function authClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { detectSessionInUrl: false },
    },
  ).auth
}

let auth: ReturnType<typeof authClient> | undefined
async function player(createGuest: boolean) {
  auth ??= authClient()
  const current = await auth.getSession()
  if (current.error) throw current.error
  let session = current.data.session
  if (!session && createGuest) {
    const result = await auth.signInAnonymously()
    if (!result.data.session) throw new Error('No guest')
    session = result.data.session
  }
  if (!session) return null
  return createFetch<paths>({
    baseUrl: process.env.NEXT_PUBLIC_API_URL,
    headers: { Authorization: 'Bearer ' + session.access_token },
  })
}

export async function journal() {
  const api = await player(false)
  if (!api) return []
  const { data, error } = await api.GET('/v1/discoveries', { cache: 'no-store' })
  if (error) throw error
  return data.observations
}

// Display only this device's identifier. Eligibility remains a server-side operation.
export async function testGuestId() {
  if (process.env.NEXT_PUBLIC_DEVELOP_TESTERS !== '1' || !auth) return
  return (await auth.getSession()).data.session?.user.id
}

export async function submit({ photo, submissionId }: Preview) {
  const digest = await crypto.subtle.digest('SHA-256', await photo.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  const api = await player(true)
  if (!api) throw new Error('No session')
  const body = { submissionId, sha256, bytes: photo.size }
  const ticket = await api.POST('/v1/uploads', { body })
  if (ticket.error) throw ticket.error
  const uploaded = await fetch(ticket.data.putUrl, {
    method: 'PUT',
    body: photo,
    referrerPolicy: 'no-referrer',
  })
  if (!uploaded.ok) throw new Error('Upload failed')
  const result = await api.POST('/v1/observations', { body })
  if (result.error) throw result.error
  return result.data
}

export async function progress(id: string, signal: AbortSignal) {
  const api = await player(false)
  if (!api) throw new Error('No session')
  const { data, error } = await api.GET('/v1/discoveries/{id}', {
    params: { path: { id } },
    signal,
    cache: 'no-store',
  })
  if (error) throw error
  return data
}

export async function artwork(id: string, signal: AbortSignal) {
  const api = await player(false)
  if (!api) throw new Error('No session')
  const { data, error } = await api.GET('/v1/cards/{id}/illustration', {
    params: { path: { id } },
    signal,
    cache: 'no-store',
    parseAs: 'blob',
  })
  if (error) throw error
  return data
}
