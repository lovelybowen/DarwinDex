import { start } from 'workflow/api'
import { discover } from '../workflows/discovery.js'
import { createApp } from './app.js'

export default createApp(async (id) => {
  await start(discover, [id])
})
