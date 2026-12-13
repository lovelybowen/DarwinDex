type PhotoInput = { callId: string; photo: Uint8Array }
type DrawingInput = PhotoInput & { speciesId: string; style: 'D' }
type Artwork = { key: string; version: string }

export interface Models {
  recognize(input: PhotoInput): Promise<{ clear: boolean; scientificName: string }>
  draw(input: DrawingInput): Promise<Artwork>
}

export interface Store {
  claim(
    id: string,
    from: 'queued' | 'recognized',
  ): Promise<{ photoKey: string; speciesId: string | null } | null>
  read(key: string): Promise<Uint8Array>
  match(name: string): Promise<string | null>
  available(species: string): Promise<boolean>
  update(id: string, stage: 'recognized' | 'stopped' | 'review', speciesId?: string): Promise<void>
  issue(id: string, art: Artwork): Promise<void>
}

// Every delivery must win the stage transition before making a model call.
// Uncertain outcomes must not be retried by a workflow step.
export function discoveryJobs(store: Store, models: Models) {
  return {
    async recognize(id: string) {
      const task = await store.claim(id, 'queued')
      if (!task) return
      try {
        const result = await models.recognize({
          callId: id + '/recognition',
          photo: await store.read(task.photoKey),
        })
        const species =
          result.clear === true && result.scientificName && (await store.match(result.scientificName))
        if (!species) return await store.update(id, 'stopped')
        await store.update(id, 'recognized', species)
      } catch {
        await store.update(id, 'review')
      }
    },
    async draw(id: string) {
      const task = await store.claim(id, 'recognized')
      if (!task) return
      try {
        if (!task.speciesId || !(await store.available(task.speciesId)))
          return await store.update(id, 'stopped')
        const callId = id + '/illustration'
        const art = await models.draw({
          callId,
          photo: await store.read(task.photoKey),
          speciesId: task.speciesId,
          style: 'D',
        })
        if (art.key !== 'illustrations/' + callId + '.png' || !art.version)
          throw new Error('Invalid artwork')
        await store.issue(id, art)
      } catch {
        await store.update(id, 'review')
      }
    },
  }
}
