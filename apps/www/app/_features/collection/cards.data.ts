type Copy = readonly [en: string, zh: string]
type Card = {
  image: string
  title: Copy
  name: Copy
  latin: string
  trait: Copy
  note: Copy
}

const cat = { name: ['Domestic Cat', '家猫'], latin: 'Felis catus' } as const

export const cats = [
  {
    ...cat,
    image: '/samples/sunlit.webp',
    art: '/card-art.webp',
    title: ['Sunlit stripes', '阳光下的条纹'],
    trait: ['Orange stripes, white bib', '橘色条纹与白胸毛'],
    note: [
      'See the pale fur under this cat’s chin? It spreads across the chest like a little white bib.',
      '看它下巴的浅色毛，一直延伸到胸前，像一条小小的白围巾。',
    ],
  },
  {
    ...cat,
    image: '/samples/sleepy.webp',
    art: '/samples/sleepy-art.webp',
    title: ['Sleepy tabby', '瞌睡虎斑'],
    trait: ['Dark stripes, sleepy eyes', '深色条纹与睡姿'],
    note: [
      'Look at the curved stripes along the flank. You can follow them all the way down to the striped tail.',
      '看它身体侧面弯弯的花纹，沿着条纹找找它的尾巴。',
    ],
  },
  {
    ...cat,
    image: '/samples/paws.webp',
    art: '/samples/paws-art.webp',
    title: ['White paws', '小白爪'],
    trait: ['White blaze, white paws', '白色鼻纹与白爪'],
    note: [
      'See the white stripe between the eyes? Follow it down to the nose, then look at those matching white paws.',
      '留意双眼之间的白色花纹，再看看它的白爪。',
    ],
  },
] as const satisfies readonly (Card & { art: string })[]

type Mystery = Pick<Card, 'note'> & {
  image: '/samples/legendary.webp'
  title: readonly ['Legendary', '传说']
  name: readonly ['???', '???']
}

export const tiers = [
  {
    image: '/samples/mallard.webp',
    title: ['Common', '普通'],
    name: ['Mallard', '绿头鸭'],
    latin: 'Anas platyrhynchos',
    trait: ['Common · Green head, yellow bill', '普通 · 绿头与黄喙'],
    note: [
      'Look for the thin white ring where the green feathers meet the chestnut breast.',
      '绿头和栗色胸脯之间，藏着一道细细的白环。',
    ],
  },
  {
    image: '/samples/rabbit.webp',
    title: ['Uncommon', '不常见'],
    name: ['European Rabbit', '穴兔'],
    latin: 'Oryctolagus cuniculus',
    trait: ['Uncommon · Tall ears, cream belly', '不常见 · 长耳与浅色腹部'],
    note: [
      'See how the light catches the pink inside those ears? The pale patch below the chin runs all the way down the belly.',
      '看看阳光下泛粉的耳朵，再找找从下巴连到腹部的浅色毛。',
    ],
  },
  {
    image: '/samples/kingfisher.webp',
    title: ['Rare', '稀有'],
    name: ['Common Kingfisher', '普通翠鸟'],
    latin: 'Alcedo atthis',
    trait: ['Rare · Blue wings, orange breast', '稀有 · 蓝色翅膀与橙色胸脯'],
    note: [
      'Follow that long, straight bill back to the orange patch behind the eye. A band of blue runs over the top of the head.',
      '顺着它长长的喙看向眼睛后面的橙色斑块，头顶还有一抹蓝色。',
    ],
  },
  {
    image: '/samples/fox.webp',
    title: ['Epic', '史诗'],
    name: ['Red Fox', '赤狐'],
    latin: 'Vulpes vulpes',
    trait: ['Epic · White tail tip, black paws', '史诗 · 白色尾尖与黑爪'],
    note: [
      'Trace the white tip of the tail around to the front paws. See how the dark fur on the legs matches the backs of the ears?',
      '从白色尾尖找到前爪，看看它腿上和耳背的深色毛。',
    ],
  },
  {
    image: '/samples/legendary.webp',
    title: ['Legendary', '传说'],
    name: ['???', '???'],
    note: [
      'Five gold stars! I’ll keep this one a mystery until you find it yourself.',
      '五颗金星！等你亲自发现它，再揭晓答案。',
    ],
  },
] as const satisfies readonly (Card | Mystery)[]
