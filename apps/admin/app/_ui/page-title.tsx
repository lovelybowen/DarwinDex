import type { ReactNode } from 'react'

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <h1 data-slot="page-title" className="sr-only">
        {title}
      </h1>
      {children && <div className="flex flex-wrap justify-end gap-3">{children}</div>}
    </>
  )
}
