import type { ReactNode } from 'react'
import ui from './workspace.module.css'

export function PageTitle({
  title,
  total,
  children,
}: {
  title: string
  total?: number
  children?: ReactNode
}) {
  return (
    <div className={ui.pageHeading}>
      <h1 data-slot="page-title" className="flex items-center gap-3">
        {title}
        {total !== undefined && (
          <span className="rounded-full bg-accent px-2.5 py-1 text-sm font-semibold tracking-normal text-primary">
            {total}
          </span>
        )}
      </h1>
      {children}
    </div>
  )
}
