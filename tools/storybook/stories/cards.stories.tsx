import { CardFace } from '@darwindex/ui/card'
import { Loading } from '../../../apps/h5/app/_ui/loading'
import { useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { CardGuide, Guide, rarity, rarityOptions } from '../../../apps/h5/app/_features/cards'
import appCss from '../../../apps/h5/app/global.css?inline'

function Cards({ english }: { english: boolean }) {
  const [closed, setClosed] = useState(false)
  const options = rarityOptions(english)
  return (
    <section lang={english ? 'en' : 'zh'} style={{ padding: 'var(--inset)' }}>
      {(Object.keys(options) as (keyof typeof options)[]).map((key) => {
        const tier = rarity(key, english)
        return (
          <p key={key}>
            <b style={{ backgroundColor: tier.backgroundColor, color: 'var(--edge)' }}>{tier.label}</b>{' '}
            {options[key]}
          </p>
        )
      })}
      <Guide
        english={english}
        introduction={false}
        toggle={() => setClosed(!closed)}
        guide={{
          id: 'example',
          closed,
          identification: {
            commonName: { en: 'Domestic Cat', zh: '家猫' },
            scientificName: 'Felis catus',
            traits: [],
            guide: { en: 'Look at the ears.', zh: '看看耳朵。' },
          },
        }}
      />
    </section>
  )
}

const meta = {
  title: 'H5/Cards',
  component: Cards,
  parameters: { appCss },
} satisfies Meta<typeof Cards>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { english: true } }
export const Chinese: Story = { args: { english: false } }

// H107/H119: the same disclosure and focus flow as CardContent.
function Inline({ english }: { english: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function toggle() {
    if (expanded) trigger.current?.focus()
    setExpanded(!expanded)
  }
  return (
    <section lang={english ? 'en' : 'zh'}>
      <CardFace
        data={{
          english,
          art: '/tabby.webp',
          name: english ? 'Domestic Cat' : '家猫',
          scientificName: 'Felis catus',
          tier: 'common',
          stats: [58, 62, 44, 86, 65, 70],
          traits: english ? 'White bib' : '白胸毛',
          fact: english ? 'Whiskers help cats sense obstacles.' : '胡须能帮助猫感知附近的障碍物。',
          by: english ? 'Found by' : '发现者',
          nickname: 'Scout',
          date: english ? 'Dec 15, 2026' : '2026年12月15日',
        }}
        introduction={english ? 'An agile hunter.' : '敏捷的猎手。'}
        guide={
          <>
            {' '}
            <u>{english ? 'Ask Dr. Lin' : '请林博士讲解'}</u>
          </>
        }
        disclosure={{ expanded, trigger, toggle }}
      >
        {expanded && (
          <CardGuide
            english={english}
            guide={{ en: 'Look at the ears.', zh: '看看耳朵。' }}
            collapse={toggle}
          />
        )}
      </CardFace>
    </section>
  )
}
function PageLoading({ english }: { english: boolean }) {
  return <Loading placement="page">{english ? 'Loading…' : '正在加载…'}</Loading>
}
export const InlineEnglish: Story = { args: { english: true }, render: Inline }
export const InlineChinese: Story = { args: { english: false }, render: Inline }
export const LoadingEnglish: Story = { args: { english: true }, render: PageLoading }
export const LoadingChinese: Story = { args: { english: false }, render: PageLoading }
