import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Guide, rarity, rarityOptions } from '../../../apps/h5/app/_features/cards'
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
