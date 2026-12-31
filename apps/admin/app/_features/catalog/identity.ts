import { missingValue } from '../../_lib/display'
import type { components } from '@darwindex/contracts/admin'

export type Translate = (en: string, zh: string) => string
export type Result = components['schemas']['CatalogResult']
export type Species = components['schemas']['CatalogRecord']
export type Draft = components['schemas']['CatalogDraft']
export type Form = Omit<Draft, 'synonyms'> & { synonyms: string }

export const providers = {
  gbif: 'GBIF',
  inat: 'iNaturalist',
  col: 'Catalogue of Life',
}

export function startForm(query: string, candidate?: Result['candidate']): Form {
  const [prefix, id] = (candidate?.sourceId ?? query).split(':')
  const provider = prefix?.toLowerCase()
  return {
    scientificName: candidate?.scientificName ?? (id ? '' : query),
    synonyms: candidate?.synonyms.join(', ') ?? '',
    source: {
      provider: provider === 'inat' || provider === 'col' ? provider : 'gbif',
      externalId: id ?? '',
      url: candidate?.url ?? '',
      version: '',
      date: '',
      license: '',
      attribution: '',
      processing: '',
    },
  }
}

export function conflicting(result: Result) {
  return result.status === 'ambiguous' || result.lookup === 'ambiguous'
}

export function reason(t: Translate, record: Species) {
  return record.matchedBy
    ? {
        source: t('Source ID', '外部编号'),
        scientificName: t('Scientific name', '学名'),
        synonym: t('Synonym', '其他学名'),
      }[record.matchedBy]
    : missingValue
}
