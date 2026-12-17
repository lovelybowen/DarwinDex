import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import diff from 'openapi-diff'

test('a player can ignore a new optional field but still needs the original receipt time', async () => {
  const content = readFileSync('packages/contracts/player.json', 'utf8')
  const sourceSpec = { content, location: 'player.json', format: 'openapi3' as const }
  const next = JSON.parse(content)
  const observation = next.components.schemas.Observation
  async function breaksOldPlayer() {
    const result = await diff.diffSpecs({
      sourceSpec,
      destinationSpec: { ...sourceSpec, location: 'next.json', content: JSON.stringify(next) },
    })
    return result.breakingDifferencesFound
  }
  observation.properties.extra = { type: 'string' }
  assert.equal(await breaksOldPlayer(), false)
  delete observation.properties.extra
  delete observation.properties.receivedAt
  observation.required = observation.required.filter((key: string) => key !== 'receivedAt')
  assert.equal(await breaksOldPlayer(), true)
})
