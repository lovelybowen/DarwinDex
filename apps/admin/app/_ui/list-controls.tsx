import type { ComponentProps } from 'react'
import { ArrowLeft, ChevronRight, RotateCcw, Search } from 'lucide-react'
import { Input } from './base/input'
import { Button } from './base/button'
import { Tooltip, TooltipContent, TooltipTrigger } from './base/tooltip'
import type { WorkspaceProps } from './workspace-nav'
import styles from './patterns.module.css'

export function ListSearch(props: ComponentProps<typeof Input>) {
  return (
    <div className={styles.search}>
      <Search aria-hidden size={16} />
      <Input {...props} type="search" className="pl-9" />
    </div>
  )
}

export function ResetFilters({
  t,
  disabled,
  onClick,
}: Pick<WorkspaceProps, 't'> & Pick<ComponentProps<typeof Button>, 'disabled' | 'onClick'>) {
  const label = t('Reset filters', '重置筛选')
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        disabled={disabled}
        render={
          <Button disabled={disabled} type="button" size="icon-lg" variant="ghost" onClick={onClick} />
        }
      >
        <RotateCcw />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function ViewRecord({
  description,
  label,
  onClick,
  dialog,
}: {
  description: string
  label: string
  onClick: () => void
  dialog?: boolean
}) {
  return (
    <Button
      aria-description={description}
      aria-haspopup={dialog ? 'dialog' : undefined}
      variant="link"
      size="sm"
      onClick={onClick}
    >
      {label}
      {!dialog && <ChevronRight aria-hidden />}
    </Button>
  )
}

export function BackButton({
  label,
  onClick,
}: {
  label: string
  onClick: ComponentProps<typeof Button>['onClick']
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        render={<Button variant="outline" size="icon-lg" onClick={onClick} />}
      >
        <ArrowLeft aria-hidden />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
