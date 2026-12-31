import { ResetFilters, ListSearch } from '../../_ui/list-controls'
import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import type { components } from '@darwindex/contracts/admin'
import css from './players.module.css'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { outcome } from './timeline'
import { reason } from './scan-outcome'

type Filters = components['schemas']['AdminScans']['filters']
export const initial: Filters = { q: '', day: '', outcome: '', species: '' }

export function ScanFilters({
  filters,
  filter,
  species,
  t,
}: {
  filters: Filters
  filter: (change: Partial<Filters>) => void
  species?: string[]
  t: WorkspaceProps['t']
}) {
  const search = t('Search scan or player ID', '搜索扫描或玩家 ID')
  return (
    <div className={css.scanFilters}>
      <ListSearch
        aria-label={search}
        placeholder={search}
        maxLength={36}
        value={filters.q}
        onChange={(e) => filter({ q: e.target.value.trim() })}
      />
      <Input
        type="date"
        aria-label={t('Received · UTC', '接收 · UTC')}
        value={filters.day}
        onChange={(e) => filter({ day: e.target.value })}
      />
      <NativeSelect
        aria-label={t('Outcome', '结果')}
        value={filters.outcome}
        onChange={(e) => filter({ outcome: e.target.value as Filters['outcome'] })}
      >
        <option value="">{t('All outcomes', '全部结果')}</option>
        {(
          ['manual', 'automatic', 'pending', 'discarded', 'deleted', 'processing', 'no_card'] as const
        ).map((k) => (
          <option key={k} value={k}>
            {outcome(t, k)}
          </option>
        ))}
        {(['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed'] as const).map((k) => (
          <option key={k} value={k}>
            {reason(t, k)}
          </option>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label={t('Species', '物种')}
        value={filters.species}
        onChange={(e) => filter({ species: e.target.value })}
      >
        <option value="">{t('All species', '全部物种')}</option>
        {Array.from(new Set([filters.species, ...(species ?? [])]))
          .filter(Boolean)
          .map((s) => (
            <option key={s} value={s} title={s}>
              {s.slice(0, 8)}
            </option>
          ))}
      </NativeSelect>
      <ResetFilters
        t={t}
        disabled={!Object.values(filters).some(Boolean)}
        onClick={() => filter(initial)}
      />
    </div>
  )
}
