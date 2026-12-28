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
    if (scientificName === 'Ailuropoda melanoleuca' || scientificName === 'Ailurus fulgens')
      Object.assign(output, pandaExample(scientificName === 'Ailurus fulgens'))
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

export function controlledSource(name: string, automatic = false) {
  const scientificName = name
    .toLowerCase()
    .replace(/ +/g, ' ')
    .replace(/^./, (letter) => letter.toUpperCase())
  const externalId =
    checked.get(scientificName) ?? (automatic ? automaticIds.get(scientificName) : undefined)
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

// Only the local provider may resolve these synthetic identities.
const profiles = [
  ['Felis catus', '家猫', 'Domestic cat', 'mammals'],
  ['Erinaceus europaeus', '欧洲刺猬', 'European hedgehog', 'mammals'],
  ['Buteo buteo', '普通鵟', 'Common buzzard', 'birds'],
  ['Lutra lutra', '欧亚水獭', 'Eurasian otter', 'mammals'],
  ['Anas platyrhynchos', '绿头鸭', 'Mallard', 'birds'],
  ['Erithacus rubecula', '欧亚鸲', 'European robin', 'birds'],
  ['Lynx lynx', '欧亚猞猁', 'Eurasian lynx', 'mammals'],
  ['Ailuropoda melanoleuca', '大熊猫', 'Giant panda', 'mammals'],
  ['Ailurus fulgens', '小熊猫', 'Red panda', 'mammals'],
  ['Panthera uncia', '雪豹', 'Snow leopard', 'mammals'],
  ['Vulpes vulpes', '赤狐', 'Red fox', 'mammals'],
] as const
const automaticIds = new Map([
  ['Ailuropoda melanoleuca', '991007'],
  ['Ailurus fulgens', '991008'],
  ['Panthera uncia', '991009'],
  ['Vulpes vulpes', '991010'],
])

export function controlledProfile(input: string) {
  const key = input.trim().toLowerCase().replace(/ +/g, ' ')
  const row = profiles.find((values) => values.slice(0, 3).some((value) => value.toLowerCase() === key))
  if (!row) return
  const [scientificName, zh, en, categoryId] = row
  return { scientificName, name: { zh, en }, categoryId }
}

function pandaExample(red: boolean) {
  const text = (zh: string, en: string) => ({ zh, en })
  return {
    guide: red
      ? {
          introduction: text(
            '小熊猫常在树上活动，以竹叶为主食。',
            'Red pandas spend much of their time in trees and feed mainly on bamboo leaves.',
          ),
          trait: text('红褐色的毛与环纹长尾', 'Reddish fur and a long, ringed tail'),
        }
      : {
          introduction: text(
            '大熊猫生活在山地竹林中，主要以竹子为食。',
            'Giant pandas live in mountain forests and feed mostly on bamboo.',
          ),
          trait: text('黑白相间的皮毛和醒目的黑眼圈', 'Black and white fur with dark eye patches'),
        },
    facts: red
      ? [
          text('长尾巴有助于保持平衡。', 'A long tail helps with balance.'),
          text('它能沿树干头朝下爬。', 'It can climb down trees head first.'),
          text('脚底也长着毛。', 'Fur covers the soles of its feet.'),
          text('它有白色的脸颊。', 'Its cheeks are white.'),
          text('它会用尾巴裹住身体。', 'It can wrap its tail around its body.'),
        ]
      : [
          text('它属于熊科。', 'It belongs to the bear family.'),
          text('宽大的臼齿适合咀嚼竹子。', 'Broad molars help it chew bamboo.'),
          text('它会爬树。', 'It can climb trees.'),
          text('幼崽出生时大部分皮肤呈粉红色。', 'Newborn cubs have mostly pink skin.'),
          text('它用腕骨形成的假拇指抓握竹子。', 'A modified wrist bone helps it grip bamboo.'),
        ],
    clues: red
      ? [
          text('看看树枝上有没有红褐色的身影。', 'Look for a reddish coat among the branches.'),
          text('注意尾巴上深浅相间的环纹。', 'Look for alternating rings on the tail.'),
          text('观察白色的耳缘。', 'Check for pale ear rims.'),
        ]
      : [
          text('在竹林里寻找黑白相间的身影。', 'Look for black and white fur among bamboo.'),
          text('找一找圆圆的黑耳朵。', 'Look for round black ears.'),
          text('观察眼睛周围的黑色斑块。', 'Look for dark patches around the eyes.'),
        ],
  }
}
