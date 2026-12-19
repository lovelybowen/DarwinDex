import {
  scanner,
  playerUpload,
  submitScan,
  submission,
  activePhoto,
  activeIllustration,
  pendingCard,
  scanProgress,
  scanOutcome,
  saveCard,
  discardCard,
  deleteCard,
  cardDecision,
  collectedIllustration,
  dexPage,
  dexCard,
  markRead,
  collectedOriginal,
  growthSummary,
  readProfile,
  editProfile,
  feedbackAttachment,
  feedbackSource,
  submitFeedback,
  readAvatar,
} from './scans.js'
import {
  listPlayers,
  readPlayer,
  readPlayerDex,
  readCardArt,
  readFeedback,
  readFeedbackImage,
  requestAdminCode,
  verifyAdminCode,
  readAdmin,
  touchAdmin,
  endAdmin,
  catalogIdentity,
  listCategories,
  createCategory,
  updateCategory,
  readDraft,
  updateDraft,
  readAssets,
  changeAssets,
  drawAssets,
  readSuggestions,
  generateSuggestions,
  readReview,
  submitReview,
  previewRollback,
  confirmRollback,
  pauseSpecies,
  resumeSpecies,
  listReleases,
  previewRelease,
  publishRelease,
  readRelease,
  readOperation,
  readBudgets,
  changeBudget,
} from './admin.js'
import {
  requestDeletion,
  verifyDeletion,
  decideDeletion,
  requestCode,
  verifyCode,
  getSession,
  endSession,
} from './login.js'
import { writeFile } from 'node:fs/promises'
import { OpenAPIHono } from '@hono/zod-openapi'
import openapiTS, { astToString } from 'openapi-typescript'
import SwaggerParser from '@apidevtools/swagger-parser'
import { authorize, receive, journal, discoveries, progress, illustration } from './observations.js'

const api = new OpenAPIHono()
api.openAPIRegistry.registerComponent('securitySchemes', 'visitor', { type: 'http', scheme: 'bearer' })
api.openAPIRegistry.registerComponent('securitySchemes', 'player', {
  type: 'apiKey',
  in: 'cookie',
  name: 'player',
})
for (const route of [
  authorize,
  receive,
  journal,
  discoveries,
  progress,
  illustration,
  requestCode,
  verifyCode,
  getSession,
  endSession,
  requestDeletion,
  verifyDeletion,
  decideDeletion,
  scanner,
  playerUpload,
  submitScan,
  submission,
  activePhoto,
  activeIllustration,
  pendingCard,
  scanProgress,
  scanOutcome,
  saveCard,
  discardCard,
  deleteCard,
  cardDecision,
  collectedIllustration,
  dexPage,
  dexCard,
  markRead,
  collectedOriginal,
  growthSummary,
  readProfile,
  editProfile,
  feedbackAttachment,
  feedbackSource,
  submitFeedback,
  readAvatar,
])
  api.openAPIRegistry.registerPath(route)

const admin = new OpenAPIHono()
admin.openAPIRegistry.registerComponent('securitySchemes', 'admin', {
  type: 'apiKey',
  in: 'cookie',
  name: 'admin',
})
for (const route of [
  listPlayers,
  readPlayer,
  readPlayerDex,
  readCardArt,
  readFeedback,
  readFeedbackImage,
  requestAdminCode,
  verifyAdminCode,
  readAdmin,
  touchAdmin,
  endAdmin,
  catalogIdentity,
  listCategories,
  createCategory,
  updateCategory,
  readDraft,
  updateDraft,
  readAssets,
  changeAssets,
  drawAssets,
  readSuggestions,
  generateSuggestions,
  readReview,
  submitReview,
  previewRollback,
  confirmRollback,
  pauseSpecies,
  resumeSpecies,
  listReleases,
  previewRelease,
  publishRelease,
  readRelease,
  readOperation,
  readBudgets,
  changeBudget,
])
  admin.openAPIRegistry.registerPath(route)

for (const [name, app] of [
  ['player', api],
  ['admin', admin],
] as const) {
  const doc = app.getOpenAPIDocument({
    openapi: '3.0.3',
    info: { title: 'DarwinDex ' + name, version: '1.0.0' },
  })
  const file = 'packages/contracts/' + name + '.json'
  await writeFile(file, JSON.stringify(doc, null, 2) + '\n')
  await SwaggerParser.validate(file)
  await writeFile(
    'packages/contracts/' + name + '.d.ts',
    astToString(await openapiTS(new URL(name + '.json', import.meta.url))),
  )
}
