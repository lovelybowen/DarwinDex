import type { components } from '@darwindex/contracts/admin'
export type Translate = (en: string, zh: string) => string
export type Summary = components['schemas']['SettingsSummary']
export type Daily = components['schemas']['DailyBudget']
export type Change = components['schemas']['SettingsChange']
export type Kind = Change['kind']
export function money(value: number | null) {
  if (value === null) return '—'
  return (
    '$' + (value / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
  )
}

export function unitCost(budget: Daily, denominator: number, t: Translate) {
  if (!denominator) return money(null)
  const cost = money(budget.settled / denominator)
  if (!budget.unknownCalls && !budget.reserved) return cost
  return (budget.settled ? cost + ' · ' : '') + t('Unsettled', '未结算')
}
