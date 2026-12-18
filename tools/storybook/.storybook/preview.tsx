import type { Preview } from '@storybook/react-vite'
import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/latin.css'
import field from '@darwindex/design/fonts/field.css?inline'

const preview: Preview = {
  parameters: { layout: 'fullscreen', throwPlayFunctionExceptions: true },
  // The first visible frame can precede a failing play function.
  afterEach({ canvasElement, id }) {
    canvasElement.dataset.completedStory = id
  },
  globalTypes: {
    fontSize: {
      toolbar: {
        title: 'Root font size',
        items: [
          { value: 'normal', title: '100%' },
          { value: 'large', title: '125%' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { fontSize: 'normal' },
  decorators: [
    (Story, { globals, parameters }) => (
      <>
        <style>{parameters.fieldPixel ?? field}</style>
        <style>{parameters.appCss}</style>
        <style>{`:root { font-size: ${globals.fontSize === 'large' ? '125%' : '100%'} }`}</style>
        <Story />
      </>
    ),
  ],
}
export default preview
