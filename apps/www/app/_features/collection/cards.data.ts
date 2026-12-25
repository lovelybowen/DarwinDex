type Copy = readonly [en: string, zh: string]
type Card = {
  image: string
  finder: string
  discovered: string
  title: Copy
  name: Copy
  tier: 'common' | 'uncommon' | 'rare' | 'epic'
  stats: readonly number[]
  fact: Copy
  latin: string
  trait: Copy
  notes: readonly [Copy, Copy, Copy]
}

type Mystery = Pick<Card, 'notes'> & {
  tier: 'legendary'
  image: '/samples/legendary.webp'
  title: readonly ['Legendary', '传说']
  name: readonly ['???', '???']
}

// Fictional discoveries stay paired with their illustrations across visits and languages.
export function discoveryCredit(card: Pick<Card, 'finder' | 'discovered'>, zh: boolean) {
  const date = new Date(card.discovered).toLocaleDateString(zh ? 'zh-CN' : 'en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  return { by: zh ? '发现者' : 'Found by', nickname: card.finder, date }
}

export const tiers = [
  {
    image: '/samples/mallard.webp',
    finder: 'Noah',
    discovered: '2026-03-21',
    tier: 'common',
    stats: [47, 42, 38, 75, 53, 63],
    fact: [
      'Why is that tail sticking up? Mallards tip forward to reach seeds and plants underwater.',
      '水面上怎么只剩一截鸭尾巴？绿头鸭把头扎进水里，翘起尾巴，就能吃到水下的种子和水草。',
    ],
    title: ['Common', '普通'],
    name: ['Mallard', '绿头鸭'],
    latin: 'Anas platyrhynchos',
    trait: ['Green head, yellow bill', '绿头与黄喙'],
    notes: [
      [
        'See the white ring below his green head? That’s a male mallard in breeding plumage. Females look quite different, but both have a *blue wing patch* edged in white. Watch for it when they take off!',
        '看到绿头下那圈白色的细线了吗？这是繁殖期的雄鸭。雌鸭一身褐色斑纹，和它很不一样。等它们展翅时找一找，两只翅膀上都有白边的*蓝色翼斑*。',
      ],
      [
        'Why does a duck reach back to its tail while grooming? A gland there makes oil. The duck spreads it with its bill as it *preens*, keeping the feathers flexible and water-resistant.',
        '绿头鸭为什么总把嘴伸到尾巴根？那里有个分泌油脂的*尾脂腺*。它用喙沾一点油，一边梳理一边抹到羽毛上，能让羽毛保持柔韧，也有助于防水。',
      ],
      [
        'Where would you look for a duck’s nest? Try the ground under thick plants. Before leaving for a short break, the mother pulls *soft down* over her eggs to keep them warm.',
        '你猜绿头鸭把蛋藏在哪里？它常在草木茂密的地面筑巢。鸭妈妈短暂离巢时，还会用喙把巢里的*绒羽*拢到蛋上，像给它们盖一床保暖的小被子。',
      ],
    ],
  },
  {
    image: '/samples/rabbit.webp',
    finder: 'Ivy',
    discovered: '2026-04-06',
    tier: 'uncommon',
    stats: [41, 32, 30, 86, 52, 79],
    fact: [
      'One burrow, many neighbours. When food and soil allow, groups of rabbits share a network of tunnels.',
      '一个兔洞里只住着一只兔子吗？食物充足、土壤松软时，穴兔常常成群生活，共用四通八达的地下通道。',
    ],
    title: ['Uncommon', '不常见'],
    name: ['European Rabbit', '穴兔'],
    latin: 'Oryctolagus cuniculus',
    trait: ['Tall ears, cream belly', '长耳与浅色腹部'],
    notes: [
      [
        'Look past the pink ears to those powerful back legs. If danger approaches, a rabbit can *thump the ground* with a hind foot. That sudden sound warns other rabbits nearby.',
        '顺着粉色耳朵往下看，找找它那双有力的后腿。察觉危险时，穴兔会用后脚*跺地示警*。草丛里传来一声闷响，附近的同伴也能收到警报。',
      ],
      [
        'A newborn rabbit has no fur and its eyes are closed. Its mother may visit the nest for just *a few minutes a day*. Her rich milk lets the young get a lot from a short feed.',
        '刚出生的小穴兔还没长毛，眼睛也没睁开。兔妈妈每天可能只回窝哺乳*几分钟*。兔奶里的营养很丰富，短短一顿就能给幼兔补充很多能量。',
      ],
      [
        'How does a rabbit get so much out of grass? Bacteria in its gut help break down the plants. The rabbit eats special soft droppings to absorb more nutrients on a *second pass*.',
        '光吃草，养分够吗？穴兔肠道里的细菌能帮忙分解植物。它还会吃下自己排出的特殊软便，让食物*再消化一次*，吸收第一遍没能利用的营养。',
      ],
    ],
  },
  {
    image: '/samples/kingfisher.webp',
    finder: 'Mia',
    discovered: '2026-05-17',
    tier: 'rare',
    stats: [48, 55, 36, 89, 64, 72],
    fact: [
      'After a dive, a kingfisher usually turns its catch headfirst to swallow it. This helps the fins slide down smoothly.',
      '翠鸟叼到小鱼后，常会先把鱼转个方向，让鱼头先入口。这样鱼鳍就能顺着滑下去，不容易卡在喉咙里。',
    ],
    title: ['Rare', '稀有'],
    name: ['Common Kingfisher', '普通翠鸟'],
    latin: 'Alcedo atthis',
    trait: ['Blue wings, orange breast', '蓝色翅膀与橙色胸脯'],
    notes: [
      [
        'See the branch just above the stream? It’s a *fishing perch*. A kingfisher tilts its head to watch for fish, dives when one comes close, then carries its catch back to the branch.',
        '看见它脚下那根伸向水面的树枝了吗？这就是翠鸟的*捕鱼瞭望台*。它会歪着头盯住水下的小鱼，瞄准后俯冲入水，再叼着猎物飞回枝头。',
      ],
      [
        'That branch is a dining table too. Before eating a fish, a kingfisher often *strikes it against the branch*. This stuns the fish, which is especially helpful when it has sharp spines.',
        '这根树枝还是翠鸟的餐桌。它捉到鱼后，常会衔着鱼往*树枝上拍打*几下，把鱼击晕。遇到身上长着尖刺的鱼，这一步尤其有用。',
      ],
      [
        'Where’s the nest? Follow the riverbank with your eyes. Kingfishers dig a *nest tunnel* in the bank. When feeding chicks, a parent holds the fish by the tail so the chick gets the head first.',
        '翠鸟的家藏在哪儿？把视线从树梢移到河岸，它会在岸壁上挖出一条*巢道*。给幼鸟送饭时，亲鸟会叼着鱼尾，让小家伙能从鱼头开始吞。',
      ],
    ],
  },
  {
    image: '/samples/fox.webp',
    finder: 'Ethan',
    discovered: '2025-11-09',
    tier: 'epic',
    stats: [63, 71, 48, 85, 82, 88],
    fact: [
      'On cold nights, a fox curls up and wraps its bushy tail over its nose and paw pads like a blanket.',
      '赤狐睡觉时，蓬松的大尾巴就像一条小毯子。天冷时，它会蜷起身子，用尾巴盖住鼻尖和脚掌保暖。',
    ],
    title: ['Epic', '史诗'],
    name: ['Red Fox', '赤狐'],
    latin: 'Vulpes vulpes',
    trait: ['White tail tip, black paws', '白色尾尖与黑爪'],
    notes: [
      [
        'Watch those pointed ears. A fox can pause to *listen for a mouse* moving beneath grass or snow. Then it pounces, even when the mouse is hidden from view.',
        '看看它竖起的尖耳朵。雪地里的赤狐有时会突然站定，侧耳听雪下老鼠移动的窸窣声。即使看不见猎物，它也能*循声扑过去*。',
      ],
      [
        'Would a silver fox belong on this card? Yes! Red foxes can have *different coat colours*, from red to silver or nearly black. Even pups in the same litter can look different.',
        '如果遇到一只银黑色的狐狸，它也可能是赤狐吗？当然！赤狐有好几种*毛色*，有的银灰，有的接近黑色。哪怕同一窝小狐狸，毛色也可能不同。',
      ],
      [
        'What’s for dinner? A fox often hunts mice and voles. But when wild berries ripen, it eats those too. Its *seasonal menu* can even include blueberries.',
        '猜猜赤狐的菜单里有没有水果？它平时常捕捉老鼠和田鼠，可到了野果成熟的季节，也会吃蓝莓。它的*菜单会随季节变化*。',
      ],
    ],
  },
  {
    image: '/samples/legendary.webp',
    tier: 'legendary',
    title: ['Legendary', '传说'],
    name: ['???', '???'],
    notes: [
      [
        'Five gold stars! Start with the *outline*. Trace each wing from the body to the tip. See how the outer feathers spread apart like fingers?',
        '五颗金星！先从*轮廓*找线索吧。沿着身体向两侧看，视线一直移到翅膀最外端。你能数出几根像手指一样分开的长羽毛？',
      ],
      [
        'Try comparing the two ends of the silhouette. One has a short, curved point. The other fans out. Which end do you think is the *direction of flight*?',
        '试着比较剪影的两端。一端伸出短短的弯钩，另一端像扇子一样散开。把这两个线索连起来，你能猜到它的*飞行方向*吗？',
      ],
      [
        'Imagine the wings folding in. Which shapes would still be visible? Look for the *tail and feet* below the body. Keep those clues in mind on your next walk.',
        '想象它把翅膀收起来，哪些轮廓还会露在外面？看看身体下方，试着分辨*尾羽和脚爪*。下次出门观察时，记得带上这条线索。',
      ],
    ],
  },
] as const satisfies readonly (Card | Mystery)[]
