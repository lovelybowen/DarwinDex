import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import Admin from '../../../apps/admin/app/page'
import appCss from '../../../apps/admin/app/theme.css?inline'

const meta = {
  title: 'Admin/A101 Sign in',
  component: Admin,
  parameters: { appCss },
} satisfies Meta<typeof Admin>
export default meta
type Story = StoryObj<typeof meta>

export const SignedOut: Story = {}
export const Unavailable: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Language' }))
    await userEvent.click(await within(document.body).findByRole('button', { name: '简体中文' }))
    await userEvent.type(canvas.getByRole('textbox'), 'admin@example.test')
    await userEvent.click(canvas.getByRole('button', { name: '发送验证码' }))
    await expect(await canvas.findByRole('alert')).toHaveTextContent('服务暂不可用，请重试。')
  },
}
