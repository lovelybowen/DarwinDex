import { pathToFileURL } from 'node:url'

for (const file of JSON.parse(process.env.DARWINDEX_PLAYER_TESTS)) {
  await import(pathToFileURL(file).href)
}
