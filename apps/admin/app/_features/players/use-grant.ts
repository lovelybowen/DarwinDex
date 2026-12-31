import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'

type Command = components['schemas']['ScanGrant']
export type Result = components['schemas']['GrantResult']
type Phase =
  | { kind: 'closed' | 'edit' | 'busy' | 'changed' | 'invalid' }
  | { kind: 'unknown'; requestId: string; command?: Command; checking?: boolean; retry?: boolean }
  | { kind: 'saved'; receipt: Result['receipt']; repeated: boolean }

const path = '/v1/admin/players/{id}/grants'

function grantMarker(playerId: string, value?: string | null) {
  const key = 'scan-grant.' + playerId
  try {
    if (value === undefined) return sessionStorage.getItem(key)
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    return null
  }
}

// Preserve the original request through uncertain replies and remounts.
export function useGrant(
  id: string,
  repeat: boolean,
  recheck: () => void,
  updated: (data: Result) => void,
) {
  const [phase, set] = useState<Phase>(() => {
    const requestId = grantMarker(id)
    return requestId ? { kind: 'unknown', requestId } : { kind: 'closed' }
  })
  async function submit(requestId: string, command?: Command) {
    const original = phase.kind === 'unknown' ? phase.command : command
    set(phase.kind === 'unknown' ? { ...phase, checking: true } : { kind: 'busy' })
    const params = { path: { id } }
    const signal = AbortSignal.timeout(10000)
    grantMarker(id, requestId)
    try {
      const reply = command
        ? await api.POST(path, { params, body: command, signal })
        : await api.GET(path, { params: { ...params, query: { requestId } }, signal })
      if ([401, 403].includes(reply.response.status)) return recheck()
      if (!reply.data && ![400, 404, 409].includes(reply.response.status)) throw new Error()
      if (!command && original && reply.response.status === 404)
        return set({ kind: 'unknown', requestId, command: original, retry: true })
      grantMarker(id, null)
      if (command && reply.response.status === 400) return set({ kind: 'invalid' })
      if (!reply.data) return set({ kind: 'changed' })
      updated(reply.data)
      set({ kind: 'saved', receipt: reply.data.receipt, repeated: repeat && !!original })
    } catch {
      set({ kind: 'unknown', requestId, command: original })
    }
  }
  return { phase, set, submit }
}
