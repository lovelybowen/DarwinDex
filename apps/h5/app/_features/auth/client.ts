import createFetch, { type ClientOptions } from 'openapi-fetch'
import type { paths } from '@darwindex/contracts/player'

type PlayerPath = Extract<keyof paths, `/v1/player/${string}`>
type AuthPath = Extract<PlayerPath, `/v1/player/auth/${string}` | '/v1/player/session'>

const options: ClientOptions = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  credentials: 'include',
  cache: 'no-store',
}

export const authApi = createFetch<Pick<paths, AuthPath>>(options)
const { GET, POST, PATCH, DELETE } = createFetch<Pick<paths, Exclude<PlayerPath, AuthPath>>>(options)
export const playerApi = { GET, POST, PATCH, DELETE }
