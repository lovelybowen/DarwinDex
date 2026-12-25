import type { Meta, StoryObj } from '@storybook/react-vite'
import fieldPixel from '@darwindex/design/fonts/www.css?inline'
import { Demo } from '../../../apps/www/app/_features/demo'
import previews from '../../../apps/www/app/_art/previews.module.css'
import home from '../../../apps/www/app/home.module.css'
import appCss from '../../../apps/www/app/global.css?inline'

// W101 · apps/www/app/[lang]/page.tsx
const meta = {
  title: 'Website/W101 Demo',
  component: Demo,
  parameters: { appCss, fieldPixel },
  render: ({ zh }) => (
    <div
      className={`${home.site} ${previews.scenes}`}
      lang={zh ? 'zh-CN' : 'en'}
      style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}
    >
      <Demo zh={zh} />
    </div>
  ),
} satisfies Meta<typeof Demo>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { zh: false } }
export const Chinese: Story = { args: { zh: true } }
