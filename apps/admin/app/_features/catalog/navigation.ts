import { scrollToContentStart } from '../../_lib/scroll'
import type { Species } from './identity'
import type { Tab } from './editor'
export type SpeciesMode = 'edit' | 'preview'

export function openSpecies(
  record: Pick<Species, 'speciesId' | 'scientificName'>,
  mode: SpeciesMode,
  {
    created = false,
    language,
    tab = 'guide',
  }: { created?: boolean; language?: 'zh' | 'en'; tab?: Tab } = {},
) {
  // The unfiltered identity lookup only returns the first 50 records.
  const query = new URLSearchParams()
  query.set('name', record.scientificName)
  if (language) query.set('lang', language)
  if (mode !== 'preview' || tab !== 'guide') query.set('tab', tab)
  const path = '/species/catalog/' + encodeURIComponent(record.speciesId)
  const url = path + '/' + mode + (query.size ? '?' + query : '')
  if (created) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  scrollToContentStart()
}
