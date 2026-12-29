import type { components } from '@darwindex/contracts/admin'
import { Badge } from '../../_ui/base/badge'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { outcome } from './timeline'

type Scan = components['schemas']['AdminScan']
type Translate = WorkspaceProps['t']
export function balance(t: Translate, key: Scan['balance']) {
  return {
    reserved: t('Reserved', '预留'),
    used: t('1 used', '扣 1 次'),
    returned: t('Returned', '当日返还'),
    carryover: t('1 used · 1 credited', '扣 1 次 · 跨日补 1 次'),
  }[key]
}
export function reason(t: Translate, key: NonNullable<Scan['reason']>) {
  return {
    no_animal: t('No animal', '未发现动物'),
    unclear: t('Unclear', '无法确认'),
    ambiguous: t('Ambiguous', '匹配不明确'),
    outside: t('Not listed', '未收录'),
    paused: t('Paused', '暂停收录'),
    failed: t('Failed', '系统失败'),
  }[key]
}
export function ScanOutcome({
  scan,
  t,
}: {
  scan: Pick<Scan, 'reason' | 'outcome' | 'deletedAt'>
  t: Translate
}) {
  return (
    <>
      <Badge
        variant={
          scan.reason === 'failed'
            ? 'destructive'
            : !scan.deletedAt && (scan.outcome === 'manual' || scan.outcome === 'automatic')
              ? 'success'
              : 'secondary'
        }
      >
        {scan.reason ? reason(t, scan.reason) : outcome(t, scan.outcome)}
      </Badge>
      {scan.deletedAt && scan.outcome !== 'deleted' && <small>{outcome(t, 'deleted')}</small>}
    </>
  )
}
