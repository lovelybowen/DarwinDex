import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import { Button } from '../../_ui/base/button'
import type { components } from '@darwindex/contracts/admin'
import css from './players.module.css'
import { Search, RotateCcw } from 'lucide-react'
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
      <div className="relative min-w-0">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          className="pl-9"
          aria-label={search}
          placeholder={search}
          maxLength={36}
          value={filters.q}
          onChange={(e) => filter({ q: e.target.value.trim() })}
        />
      </div>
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
      <Button
        variant="ghost"
        size="icon"
        title={t('Reset filters', '重置筛选')}
        aria-label={t('Reset filters', '重置筛选')}
        disabled={!Object.values(filters).some(Boolean)}
        onClick={() => filter(initial)}
      >
        <RotateCcw />
      </Button>
    </div>
  )
}
