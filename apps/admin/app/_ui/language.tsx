import { useState } from 'react'
import { Check, ChevronRight, Globe } from 'lucide-react'
import { Button } from './base/button'
import { Popover, PopoverContent, PopoverTrigger } from './base/popover'

export function Language({
  zh,
  choose,
  closeAccount,
}: {
  zh: boolean
  choose: (zh: boolean) => void
  closeAccount?: () => void
}) {
  const [open, setOpen] = useState(false)
  const label = zh ? '语言' : 'Language'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={label}
        title={label}
        render={
          <Button
            variant="ghost"
            size={closeAccount ? 'default' : 'icon'}
            className={closeAccount ? 'justify-start h-10' : undefined}
          />
        }
      >
        <Globe />
        {closeAccount && (
          <>
            {label}
            <ChevronRight className="ml-auto" />
          </>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        className="w-40 gap-1 p-1"
        align={closeAccount ? 'start' : 'end'}
        side={closeAccount ? 'right' : 'bottom'}
      >
        {(['en', 'zh-CN'] as const).map((lang) => {
          const active = zh === (lang === 'zh-CN')
          return (
            <Button
              variant="ghost"
              className="justify-between"
              key={lang}
              lang={lang}
              aria-pressed={active}
              onClick={() => {
                choose(lang === 'zh-CN')
                setOpen(false)
                closeAccount?.()
              }}
            >
              {lang === 'en' ? 'English' : '简体中文'}
              {active && <Check />}
            </Button>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
