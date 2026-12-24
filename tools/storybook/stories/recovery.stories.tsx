import { useCallback, useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Recovery } from '../../../apps/h5/app/_ui/recovery'
import { Toast } from '../../../apps/h5/app/_ui/toast'
import appCss from '../../../apps/h5/app/global.css?inline'

// Session recovery and short operation failures from PlayerAuth, without network access.
function Connection({ english }: { english: boolean }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const clear = useCallback(() => setFailed(false), [])
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => {
      setBusy(false)
      setFailed(true)
    }, 800)
    return () => clearTimeout(timer)
  }, [busy])
  return (
    <>
      <Recovery
        kind="connection"
        english={english}
        busy={busy}
        retry={() => {
          clear()
          setBusy(true)
        }}
      />
      <Toast
        tone="error"
        clear={clear}
        message={failed ? (english ? 'Try again later.' : '请稍后重试。') : undefined}
      />
    </>
  )
}
const meta = { title: 'H5/Recovery', component: Connection, parameters: { appCss } } satisfies Meta<
  typeof Connection
>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { english: true } }
export const Chinese: Story = { args: { english: false } }
