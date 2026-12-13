import { writeFile } from 'node:fs/promises'
import { OpenAPIHono } from '@hono/zod-openapi'
import openapiTS, { astToString } from 'openapi-typescript'
import SwaggerParser from '@apidevtools/swagger-parser'
import { authorize, receive, journal, discoveries, progress, illustration } from './observations.js'

const api = new OpenAPIHono()
api.openAPIRegistry.registerComponent('securitySchemes', 'visitor', { type: 'http', scheme: 'bearer' })
for (const route of [authorize, receive, journal, discoveries, progress, illustration])
  api.openAPIRegistry.registerPath(route)
const doc = api.getOpenAPIDocument({
  openapi: '3.0.3',
  info: { title: 'DarwinDex player', version: '1.0.0' },
})
const file = 'packages/contracts/player.json'
await writeFile(file, JSON.stringify(doc, null, 2) + '\n')
await SwaggerParser.validate(file)
await writeFile(
  'packages/contracts/player.d.ts',
  astToString(await openapiTS(new URL('player.json', import.meta.url))),
)
