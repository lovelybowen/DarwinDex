import { useState } from 'react'
import { ChevronDown, LogOut } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from './base/popover'
import { Button } from './base/button'

export type AccountProps = {
  t: (en: string, zh: string) => string
  language: (close: () => void) => React.ReactNode
  email?: string
  logout: () => void
}

export function Account({ email, language, logout, t }: AccountProps) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={email}
        title={email}
        render={<Button variant="ghost" className="gap-2.5 px-1.5 py-1" />}
      >
        <span className="grid size-9 place-items-center rounded-full bg-accent font-semibold uppercase text-primary">
          {email?.slice(0, 1)}
        </span>
        <span className="hidden max-w-48 truncate text-sm sm:block">{email}</span>
        <ChevronDown />
      </PopoverTrigger>
      <PopoverContent aria-label={email} align="end" className="w-60 gap-1 p-1.5">
        <div className="border-b px-2 py-2 text-sm wrap-anywhere text-muted-foreground">{email}</div>
        {language(() => setOpen(false))}
        <Button className="justify-start h-10" variant="ghost" onClick={logout}>
          <LogOut data-icon="inline-start" />
          {t('Sign out', '退出登录')}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
