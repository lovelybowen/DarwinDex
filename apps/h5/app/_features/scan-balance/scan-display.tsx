import type { components } from '@darwindex/contracts/player'
import { StatusDisplay } from '../../_ui/navigation'

export function ScanDisplay({
  english,
  balance,
  offline,
}: {
  english: boolean
  balance: Pick<components['schemas']['ScanBalance'], 'remaining' | 'allowance' | 'extraRemaining'>
  offline?: boolean
}) {
  const { remaining, allowance, extraRemaining } = balance
  const tr = (zh: string, en: string) => (english ? en : zh)
  return (
    <StatusDisplay live large={remaining >= 100}>
      {offline ? tr('已离线', 'OFFLINE') : tr('剩余次数', 'SCANS LEFT')}
      <strong>
        {extraRemaining > 0
          ? tr(`${remaining} 次`, `${remaining} ${remaining === 1 ? 'SCAN' : 'SCANS'}`)
          : `${remaining}/${allowance}`}
      </strong>
    </StatusDisplay>
  )
}
