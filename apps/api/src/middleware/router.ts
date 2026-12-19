import { OpenAPIHono } from '@hono/zod-openapi'
import type { Context, Env } from 'hono'
import { HTTPException } from 'hono/http-exception'

export function apiRouter<E extends Env = Env>(
  failure: (code: 'invalid_request' | 'unavailable', c: Context<E>) => object = (code) => ({ code }),
) {
  const app = new OpenAPIHono<E>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json(failure('invalid_request', c), 400)
    },
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException && (error.status === 400 || error.status === 415))
      return c.json(failure('invalid_request', c), 400)
    return c.json(failure('unavailable', c), 503)
  })
  return app
}
