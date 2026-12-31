import { useEffect, useState } from 'react'
import { Search, ArrowUpRight, PawPrint } from 'lucide-react'
import { sections, speciesMenus, type Section, type SpeciesMenu } from '../_lib/sections'
import { Button } from './base/button'
import { Input } from './base/input'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './base/dialog'

export function MenuSearch({
  t,
  disabled,
  select,
  visit,
}: {
  t: (en: string, zh: string) => string
  disabled?: boolean
  select: (key: Section) => void
  visit: (slug: SpeciesMenu) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  function toggle(next: boolean) {
    setOpen(next)
    setQuery('')
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        disabled ||
        e.isComposing ||
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== 'k' ||
        document.querySelector('[role=dialog]')
      )
        return
      e.preventDefault()
      toggle(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [disabled])
  const label = t('Search menus', '搜索菜单')
  const options = [
    ...sections
      .filter((item) => item.key !== 'catalog')
      .map(({ en, zh, icon, key }) => ({ en, zh, icon, go: () => select(key) })),
    ...speciesMenus.map(({ en, zh, slug }) => ({ en, zh, icon: PawPrint, go: () => visit(slug) })),
  ].filter(({ en, zh }) => (en + ' ' + zh).toLowerCase().includes(query.trim().toLowerCase()))
  function choose(go: () => void) {
    toggle(false)
    go()
  }
  return (
    <Dialog open={open && !disabled} onOpenChange={toggle}>
      <DialogTrigger
        disabled={disabled}
        aria-label={label}
        render={
          <Button variant="outline" className="justify-start gap-2 text-muted-foreground xl:w-52" />
        }
      >
        <Search />
        <span className="hidden xl:inline">{label}</span>
        <kbd className="ml-auto hidden rounded border px-1.5 text-xs xl:inline">Ctrl K</kbd>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{label}</DialogTitle>
        <Input
          type="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && options[0]) choose(options[0].go)
          }}
        />
        <div className="grid gap-1">
          {options.map(({ en, zh, icon: Icon, go }) => (
            <Button variant="ghost" className="justify-start" key={en} onClick={() => choose(go)}>
              <Icon />
              {t(en, zh)}
              <ArrowUpRight className="ml-auto" />
            </Button>
          ))}
          {!options.length && <p role="status">{t('No matches', '没有匹配的菜单')}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
