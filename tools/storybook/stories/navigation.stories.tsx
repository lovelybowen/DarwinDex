import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Handheld } from '../../../apps/h5/app/_ui/handheld'
import {
  CardNavigation,
  PlayerNavigation,
  ScanKey,
  StatusDisplay,
} from '../../../apps/h5/app/_ui/navigation'
import appCss from '../../../apps/h5/app/global.css?inline'

// H103 scanner.tsx, H115 dex.tsx and H126 profile.tsx. Synthetic balances and account data.
type Example = { english: boolean; state: 'ready' | 'busy' | 'interrupted' | 'card' }
function Navigation({ english, state }: Example) {
  const [current, select] = useState<'dex' | 'profile' | undefined>()
  const [reading, setReading] = useState(state === 'card')
  const busy = state === 'busy'
  const interrupted = state === 'interrupted'
  const section = busy ? 'profile' : current
  const tr = (zh: string, en: string) => (english ? en : zh)
  // H119 dex-reader.tsx and the saved state in pending-card.tsx.
  if (reading)
    return (
      <Handheld
        english={english}
        title={tr('我的卡片', 'MY CARD')}
        secondary={
          <CardNavigation
            english={english}
            shareDescriptionId="share-note"
            dex={() => {
              select('dex')
              setReading(false)
            }}
          >
            <StatusDisplay>
              {tr('家猫', 'Domestic Cat')}
              <strong>{tr('1 张卡', '1 CARD')}</strong>
            </StatusDisplay>
          </CardNavigation>
        }
        primary={<ScanKey english={english} again scan={() => setReading(false)} />}
      >
        <p id="share-note">{tr('分享暂不可用。', 'Sharing is unavailable.')}</p>
      </Handheld>
    )
  const title =
    section === 'profile'
      ? tr('个人资料', 'PROFILE')
      : section === 'dex'
        ? tr('我的图鉴', 'MY DEX')
        : tr('扫描器', 'SCANNER')
  return (
    <Handheld
      english={english}
      title={title}
      blocked={interrupted && !section}
      secondary={
        <PlayerNavigation
          english={english}
          current={section}
          unread={!interrupted}
          busy={busy}
          dex={() => select('dex')}
          profile={() => select('profile')}
        >
          {section === 'dex' ? (
            <StatusDisplay>
              {tr('物种', 'SPECIES')}
              <strong>1/200</strong>
            </StatusDisplay>
          ) : section === 'profile' ? (
            <StatusDisplay>
              {tr('等级', 'LEVEL')}
              <strong>LV.&nbsp;2</strong>
            </StatusDisplay>
          ) : (
            <StatusDisplay live large>
              {tr('剩余次数', 'SCANS LEFT')}
              <strong>{tr('100 次', '100 SCANS')}</strong>
            </StatusDisplay>
          )}
        </PlayerNavigation>
      }
      primary={
        interrupted && !section ? (
          <button data-key="main" type="button" disabled>
            {tr('已暂停', 'PAUSED')}
          </button>
        ) : (
          <ScanKey english={english} busy={busy} scan={() => select(undefined)} />
        )
      }
    >
      {busy && <p role="status">{tr('正在退出…', 'Signing out…')}</p>}
      {interrupted && !section && <p role="alert">{tr('扫描暂停', 'Scanning paused')}</p>}
    </Handheld>
  )
}
const meta = { title: 'H5/Navigation', component: Navigation, parameters: { appCss } } satisfies Meta<
  typeof Navigation
>
export default meta
type Story = StoryObj<typeof meta>
export const English: Story = { args: { english: true, state: 'ready' } }
export const Chinese: Story = { args: { english: false, state: 'ready' } }
export const Busy: Story = { args: { english: true, state: 'busy' } }
export const Interrupted: Story = { args: { english: false, state: 'interrupted' } }
export const CardEnglish: Story = { args: { english: true, state: 'card' } }
export const CardChinese: Story = { args: { english: false, state: 'card' } }
