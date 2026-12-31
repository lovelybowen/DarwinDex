import type { Meta, StoryObj } from '@storybook/react-vite'
import action from '@darwindex/ui/action.module.css'
import fieldPixel from '@darwindex/design/fonts/www.css?inline'
import home from '../../../apps/www/app/home.module.css'
import website from '../../../apps/www/app/global.css?inline'

const meta = { title: 'Shared UI/Primary action' } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// W101 Entry. Keep navigation local in the preview.
export const Link: Story = {
  parameters: { appCss: website, fieldPixel },
  render: () => (
    <div className={home.site} data-direct="true">
      <div className={home.direct}>
        <a className={action.primary} href="#explore" lang="en">
          Start Exploring
        </a>
        <a className={action.primary} href="#explore-zh" lang="zh-CN">
          开始探索
        </a>
      </div>
    </div>
  ),
}

// Exercise the native submit variant under the same theme as the link.
export const Submit: Story = {
  parameters: { appCss: website, fieldPixel },
  render: () => (
    <form onSubmit={(event) => event.preventDefault()}>
      <button className={action.primary} type="submit" lang="en">
        Send code
      </button>
      <button className={action.primary} type="submit" lang="zh-CN" disabled>
        请稍候…
      </button>
    </form>
  ),
}
