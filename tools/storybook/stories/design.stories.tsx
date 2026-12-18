import type { Meta, StoryObj } from '@storybook/react-vite'
import appCss from '../../../apps/www/app/global.css?inline'

// Shared tokens from @darwindex/design, consumed by all three frontend layouts.
const meta = {
  title: 'Shared UI/Design tokens',
  parameters: { appCss },
  render: () => (
    <section
      style={{
        margin: 'var(--inset)',
        padding: 'var(--inset)',
        background: 'var(--surface)',
        color: 'var(--ink)',
        borderRadius: 'var(--panel)',
      }}
    >
      <h1 lang="zh-CN" style={{ font: 'var(--heading-zh)', fontWeight: 'bold' }}>
        开始探索
      </h1>
      <p lang="zh-CN" style={{ font: 'var(--body-zh)' }}>
        通过邮箱登录或注册。
      </p>
      <h1 lang="en" style={{ font: 'var(--heading-en)' }}>
        Start exploring
      </h1>
      <p lang="en" style={{ font: 'var(--body-en)' }}>
        Sign in or register by email.
      </p>
    </section>
  ),
} satisfies Meta
export default meta
export const Typography: StoryObj<typeof meta> = {}
