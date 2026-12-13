type PhotoInput = { callId: string; photo: Uint8Array }
type DrawingInput = PhotoInput & { speciesId: string; style: 'D'; outputKey: string }
type Artwork = { key: string; version: string }

export interface Models {
  recognize(input: PhotoInput): Promise<{ clear: boolean; scientificName: string }>
  draw(input: DrawingInput): Promise<Artwork>
}

export interface Store {
  claim(id: string, from: 'queued' | 'recognized'): Promise<boolean>
  load(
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
      const task = await store.load(id, 'queued')
      if (!task) return
      const photo = await store.read(task.photoKey)
      if (!(await store.claim(id, 'queued'))) return
      try {
        const result = await models.recognize({
          callId: id + '/recognition',
          photo,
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
      const task = await store.load(id, 'recognized')
      if (!task) return
      const photo = await store.read(task.photoKey)
      const available = task.speciesId && (await store.available(task.speciesId))
      if (!(await store.claim(id, 'recognized'))) return
      if (!task.speciesId || !available) return store.update(id, 'stopped')
      try {
        const callId = id + '/illustration'
        const outputKey = 'illustrations/' + callId + '.png'
        const art = await models.draw({
          outputKey,
          callId,
          photo,
          speciesId: task.speciesId,
          style: 'D',
        })
        if (art.key !== outputKey || !art.version) throw new Error('Invalid artwork')
        await store.issue(id, art)
      } catch {
        await store.update(id, 'review')
      }
    },
  }
}
