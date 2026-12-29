import { CircleAlert, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Alert, AlertDescription } from './base/alert'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from './base/empty'
import { Skeleton } from './base/skeleton'

export function Pending({ children }: { children: string }) {
  return (
    <div role="status" className="grid w-full min-w-0 gap-3 p-5">
      <span className="sr-only">{children}</span>
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  )
}

export function NoResults({ children }: { children: ReactNode }) {
  return (
    <Empty role="status" className="min-h-44">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{children}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

export function ReadError({ children }: { children: ReactNode }) {
  return (
    <Alert variant="destructive" className="items-center p-4">
      <CircleAlert />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        {children}
      </AlertDescription>
    </Alert>
  )
}
