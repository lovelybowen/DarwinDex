import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { DiscardDialog } from '../../../apps/h5/app/_features/collection'
import appCss from '../../../apps/h5/app/global.css?inline'

function DiscardExample({ english, left }: { english: boolean; left: number }) {
  const [state, setState] = useState<'confirm' | 'failed' | 'closed'>('confirm')
  return (
    <section lang={english ? 'en' : 'zh'}>
      <button onClick={() => setState('confirm')}>{english ? 'DISCARD' : '丢弃'}</button>
      {state !== 'closed' && (
        <DiscardDialog
          english={english}
          name={english ? 'Domestic Cat' : '家猫'}
          scientificName="Felis catus"
          art="/tabby.webp"
          left={left}
          pending={false}
          failed={state === 'failed'}
          cancel={() => setState('closed')}
          confirm={() => setState('failed')}
        />
      )}
    </section>
  )
}

const meta = {
  title: 'H5/Collection',
  component: DiscardExample,
  parameters: { appCss },
} satisfies Meta<typeof DiscardExample>
export default meta
type Story = StoryObj<typeof meta>
export const ConfirmDiscard: Story = { args: { english: true, left: 55 } }
export const CheckingExpiry: Story = { args: { english: false, left: 0 } }
