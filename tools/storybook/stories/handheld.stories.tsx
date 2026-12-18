import type { Meta, StoryObj } from '@storybook/react-vite'
import { Handheld } from '../../../apps/h5/app/_ui/handheld'
import { Mail, Policy } from '../../../apps/h5/app/sign-in-content'
import appCss from '../../../apps/h5/app/global.css?inline'

// H101 · apps/h5/app/page.tsx. A disabled key leaves the console available.
const meta = {
  title: 'H5/H101 Handheld',
  parameters: { appCss },
  render: ({ english }) => {
    const tr = (zh: string, en: string) => (english ? en : zh)
    return (
      <Handheld
        english={english}
        title={tr('登录', 'SIGN IN')}
        primary={
          <button type="submit" disabled>
            <Mail />
            {tr('发送验证码', 'EMAIL ME A CODE')}
          </button>
        }
      >
        <Policy tr={tr} />
      </Handheld>
    )
  },
} satisfies Meta<{ english: boolean }>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { english: true } }
export const Chinese: Story = { args: { english: false } }
