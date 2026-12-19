import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { DexFilters, type Filters } from '../../../apps/h5/app/_features/dex'
import { Handheld } from '../../../apps/h5/app/_ui/handheld'
import { ReadFeedback } from '../../../apps/h5/app/_ui/read-feedback'
import appCss from '../../../apps/h5/app/global.css?inline'

function DexExample({ english }: { english: boolean }) {
  const [filters, apply] = useState<Filters>({ q: 'Cat' })
  const [editing, edit] = useState(false)
  const [failed, fail] = useState(true)
  return (
    <Handheld
      english={english}
      title={english ? 'MY DEX' : '我的图鉴'}
      primary={
        <button data-key="neutral" onClick={() => edit(true)}>
          {english ? 'Filter & sort' : '筛选和排序'}
        </button>
      }
    >
      <section style={{ padding: 'var(--pad)' }}>
        {failed ? (
          <ReadFeedback state="error" label={english ? 'Retry' : '重试'} retry={() => fail(false)}>
            {english ? 'Could not load this card.' : '无法读取这张卡片。'}
          </ReadFeedback>
        ) : filters.q ? (
          <ReadFeedback state="empty">
            <h1>{english ? 'No matches' : '没有匹配结果'}</h1>
            <p>{filters.q}</p>
          </ReadFeedback>
        ) : (
          <ReadFeedback state="loading">{english ? 'Loading…' : '正在加载…'}</ReadFeedback>
        )}
        {editing && (
          <DexFilters
            english={english}
            filters={filters}
            close={() => edit(false)}
            apply={(next) => {
              apply(next)
              edit(false)
            }}
          />
        )}
      </section>
    </Handheld>
  )
}

const meta = {
  title: 'H5/Dex',
  component: DexExample,
  parameters: { appCss },
} satisfies Meta<typeof DexExample>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { english: true } }
export const Chinese: Story = { args: { english: false } }
