import type { StorybookConfig } from '@storybook/react-vite'
import { fileURLToPath } from 'node:url'

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../stories/**/*.stories.tsx'],
  staticDirs: [
    '../../../apps/www/public',
    '../../../apps/admin/public',
    // Both public directories have a licenses/FieldPixel-OFL.txt, for different subsets.
    { from: '../../../apps/www/public/licenses', to: '/licenses/www' },
    { from: '../../../apps/admin/public/licenses', to: '/licenses/admin' },
  ],
  core: { disableTelemetry: true },
  typescript: { reactDocgen: false },
  viteFinal(config) {
    config.css = {
      ...config.css,
      postcss: fileURLToPath(new URL('../../../apps/admin/', import.meta.url)),
    }
    config.plugins ??= []
    config.plugins.push({
      name: 'darwindex-preview',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './session' && importer?.endsWith('/apps/admin/app/_features/auth/index.tsx')) {
          return fileURLToPath(new URL('./admin-session.ts', import.meta.url))
        }
      },
      load(id) {
        if (id.endsWith('/apps/h5/app/_features/auth/index.ts')) {
          return "export { Mail, Policy } from './sign-in-content'"
        }
        if (id.endsWith('/apps/h5/app/_features/cards/index.ts')) {
          return "export { CardGuide, Guide } from './guide'; export { rarity, rarityOptions } from '@darwindex/ui/rarity'"
        }
        if (id.endsWith('/apps/h5/app/_features/collection/index.ts')) {
          return "export { DiscardDialog } from './discard-dialog'"
        }
        if (id.endsWith('/apps/h5/app/_features/dex/index.ts')) {
          return "export { DexFilters } from './dex-filters'"
        }
        const session =
          id.includes('/apps/admin/app/_features/auth/session.ts') ||
          /\/apps\/h5\/app\/_features\/auth\/(player-session|client)\.ts/.test(id)
        if (session || /\/(apps\/api|packages\/(ai|jobs))\//.test(id)) {
          this.error('Storybook must not load sessions or backend modules: ' + id)
        }
      },
    })
    return config
  },
}
export default config
