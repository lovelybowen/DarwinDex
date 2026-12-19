export const preset = { rules: 'v1', prompt: 'v3', skill: 'v2', model: 'local-fixture-v1' }

export const catalogFixture = {
  async generate(
    {
      scientificName,
      source,
    }: { scientificName: string; source: { provider: string; externalId: string; version: string } },
    part: string,
  ) {
    const stats = [58, 62, 44, 86, 65, 70]
    const difficulty = [1, 1, 2, 2, 2]
    const weighted = [35, 20, 20, 15, 10].reduce((sum, w, i) => sum + w * difficulty[i]!, 0) / 100
    const output: Record<string, unknown> = {
      guide: {
        introduction: {
          en: scientificName + ' uses sensitive hearing and a keen sense of balance when hunting.',
          zh: scientificName + ' 捕猎时听觉灵敏，平衡感强。',
        },
        trait: { en: 'Sensitive whiskers', zh: '触须灵敏' },
      },
      facts: [
        { en: 'Whiskers sense nearby objects.', zh: '触须能感知附近的物体。' },
        { en: 'Soft pads cushion each step.', zh: '柔软的肉垫能缓冲脚步。' },
        { en: 'The tail helps with balance.', zh: '尾巴帮助保持平衡。' },
        { en: 'Mobile ears help locate sounds.', zh: '可转动的耳朵有助于判断声音方向。' },
        { en: 'The pupils widen in dim light.', zh: '光线暗时瞳孔会放大。' },
      ],
      clues: [
        { en: 'Look for a long, curving tail.', zh: '找一找弯曲的长尾巴。' },
        { en: 'Watch for ears turning toward a sound.', zh: '注意随声音转动的耳朵。' },
        { en: 'Look for whiskers beside the nose.', zh: '观察鼻子两旁的长须。' },
      ],
      scores: {
        rarity: 'common',
        difficulty,
        weighted,
        stats,
        ovr: Math.round(stats.reduce((a, b) => a + b, 0) / 6),
      },
    }
    if (source.version === 'fixture-v1' && source.externalId === '990875' && part === 'all')
      delete output.clues
    return { charge: 1000, output: part === 'all' ? output : { [part]: output[part] }, source }
  },
}

const checked = new Map([
  ['Erinaceus europaeus', '990871'],
  ['Buteo buteo', '990872'],
  ['Lutra lutra', '990873'],
  ['Anas platyrhynchos', '990874'],
  ['Erithacus rubecula', '990875'],
  ['Lynx lynx', '990871'],
])

export function controlledSource(name: string) {
  const scientificName = name
    .toLowerCase()
    .replace(/ +/g, ' ')
    .replace(/^./, (letter) => letter.toUpperCase())
  const externalId = checked.get(scientificName)
  if (!externalId) return
  return {
    scientificName,
    synonyms: [],
    source: {
      provider: 'gbif',
      externalId,
      url: 'https://www.gbif.org/species/' + externalId,
      version: 'fixture-v1',
      date: '2026-12-19',
      license: 'CC0',
      attribution: 'Local fixture',
      processing: 'Synthetic match',
    },
  }
}
