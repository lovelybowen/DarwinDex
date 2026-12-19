import { controlledModels } from '@darwindex/ai/controlled'
import { database, type DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { discoveryJobs, type Models } from '@darwindex/jobs/discovery'

export function guestJobs() {
  const photos = privatePhotos()
  return jobs(database(), photos, controlledModels(photos))
}

export function jobs(db: DatabaseClient, photos: ReturnType<typeof privatePhotos>, models: Models) {
  return discoveryJobs(
    {
      async load(id, from) {
        const { data } = await db
          .from('pending_tasks')
          .select('species_id,observations!inner(photo_key)')
          .eq('observation_id', id)
          .eq('stage', from)
          .maybeSingle()
          .throwOnError()
        return data && { speciesId: data.species_id, photoKey: data.observations.photo_key }
      },
      async claim(id, from) {
        const { data } = await db
          .from('pending_tasks')
          .update({ stage: from === 'queued' ? 'recognizing' : 'drawing' })
          .eq('observation_id', id)
          .eq('stage', from)
          .select('observation_id')
          .maybeSingle()
          .throwOnError()
        return !!data
      },
      read: photos.read,
      async match(name) {
        const { data } = await db
          .from('species')
          .select('id')
          .eq('scientific_name', name)
          .eq('collecting', true)
          .maybeSingle()
          .throwOnError()
        return data?.id ?? null
      },
      async available(species) {
        const { data } = await db
          .from('species')
          .select('collecting')
          .eq('id', species)
          .maybeSingle()
          .throwOnError()
        return data?.collecting === true
      },
      async update(id, stage, speciesId) {
        await db
          .from('pending_tasks')
          .update({ stage, species_id: speciesId })
          .eq('observation_id', id)
          .in('stage', ['recognizing', 'drawing'])
          .throwOnError()
      },
      async issue(task, art) {
        await db.rpc('issue_card', { task, artwork: art.key, version: art.version }).throwOnError()
      },
    },
    models,
  )
}
