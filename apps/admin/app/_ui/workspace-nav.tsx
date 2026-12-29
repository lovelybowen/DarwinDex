import { Fragment, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from './base/popover'
import { Button } from './base/button'
import {
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleUserRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { cn } from 'cn'
import {
  sections,
  speciesMenus,
  navigateSpecies,
  type SpeciesMenu,
  type Section,
} from '../_lib/sections'

const sidebarKey = 'admin.sidebarCollapsed'

export type WorkspaceProps = {
  t: (en: string, zh: string) => string
  lang: string
  language: (close: () => void) => React.ReactNode
  email?: string
  back: () => void
  logout: () => void
  navigate: (page: Exclude<Section, 'dashboard'>) => void
  recheck: () => void
  retry?: () => void
}

function Account({
  collapsed,
  email,
  language,
  logout,
  t,
}: Pick<WorkspaceProps, 'email' | 'language' | 'logout' | 't'> & { collapsed: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <footer className="mt-auto border-t pt-3">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger title={email} render={<Button variant="ghost" className="w-full h-11 gap-2" />}>
          <CircleUserRound />
          <span
            className={
              collapsed ? 'sr-only' : 'min-w-0 flex-1 whitespace-normal text-left text-xs line-clamp-2'
            }
          >
            {email}
          </span>
          {!collapsed && <ChevronsUpDown />}
        </PopoverTrigger>
        <PopoverContent aria-label={email} align="start" side="top" className="w-52 gap-1 p-1">
          {language(() => setOpen(false))}
          <Button className="justify-start h-10" variant="ghost" onClick={logout}>
            <LogOut data-icon="inline-start" />
            {t('Sign out', '退出登录')}
          </Button>
        </PopoverContent>
      </Popover>
    </footer>
  )
}

export function WorkspaceNav({
  t,
  back,
  email,
  language,
  logout,
  navigate,
  section,
  speciesMenu,
  reset,
  busy,
  detail,
  timestamp,
  actions,
  children,
  canLeave,
}: Pick<WorkspaceProps, 't' | 'back' | 'email' | 'language' | 'logout' | 'navigate'> & {
  canLeave?: () => boolean
  speciesMenu?: SpeciesMenu
  section: Section
  reset: () => void
  busy?: boolean
  detail?: string
  timestamp?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const guarded = (go: () => void) => () => {
    if (!canLeave || canLeave()) go()
  }
  const { en, zh } = sections.find(({ key }) => key === section)!
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(sidebarKey) === 'true'
    } catch {
      return false
    }
  })
  const [expanded, setExpanded] = useState(section === 'catalog')
  const active =
    section === 'catalog'
      ? speciesMenus.find(
          (item) => item.slug === (speciesMenu === 'categories' ? 'categories' : 'catalog'),
        )
      : undefined
  const open = expanded && !collapsed
  function toggleSpecies() {
    if (collapsed) toggleSidebar()
    setExpanded(!open)
  }
  const toggleLabel = collapsed ? t('Expand sidebar', '展开侧栏') : t('Collapse sidebar', '收起侧栏')
  function toggleSidebar() {
    setCollapsed(!collapsed)
    try {
      localStorage.setItem(sidebarKey, String(!collapsed))
    } catch {
      // The current view still works when browser storage is disabled.
    }
  }
  return (
    <>
      {email && (
        <aside
          inert={busy}
          className={cn(
            'admin-ui sticky top-0 z-10 flex h-dvh flex-col gap-4 self-start border-r bg-muted/40 p-3 max-[760px]:static max-[760px]:h-auto max-[760px]:w-full max-[760px]:border-r-0 max-[760px]:border-b',
            collapsed ? 'w-[72px] px-2' : 'w-[242px]',
          )}
        >
          <div className="flex h-12 items-center justify-center px-2">
            {!collapsed && (
              <div className="brand h-9 w-full max-w-40 bg-left" role="img" aria-label="DarwinDex" />
            )}
            {collapsed && (
              <div
                className="brand size-[32px] shrink-0 bg-left bg-size-[151px_auto]"
                role="img"
                aria-label="DarwinDex"
              />
            )}
          </div>
          <nav
            aria-label={t('Workspace', '管理区')}
            className={cn(
              'grid min-h-0 gap-1 overflow-y-auto p-1',
              collapsed
                ? 'max-[760px]:grid-cols-4'
                : 'max-[760px]:grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))]',
            )}
          >
            {sections.map(({ key, en, zh, icon: Icon }) => (
              <Fragment key={key}>
                {!collapsed && (key === 'dashboard' || key === 'budgets') && (
                  <div className="col-span-full px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                    {key === 'dashboard' ? t('Workspace', '管理区') : t('Administration', '管理设置')}
                  </div>
                )}
                <Button
                  variant="ghost"
                  className={cn(
                    'w-full min-h-10 h-auto gap-3 py-2 text-left whitespace-normal',
                    collapsed ? 'px-0' : 'justify-start',
                    section === key &&
                      'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
                  )}
                  title={collapsed ? t(en, zh) : undefined}
                  aria-current={section === key && key !== 'catalog' ? 'page' : undefined}
                  aria-expanded={key === 'catalog' ? open : undefined}
                  aria-controls={key === 'catalog' && open ? 'species-menu' : undefined}
                  onClick={
                    key === 'catalog'
                      ? toggleSpecies
                      : section === key
                        ? guarded(reset)
                        : key === 'dashboard'
                          ? guarded(back)
                          : guarded(() => navigate(key))
                  }
                >
                  <Icon />
                  <span className={collapsed ? 'sr-only' : undefined}>{t(en, zh)}</span>
                  {key === 'catalog' && !collapsed && (
                    <ChevronDown className={cn('ml-auto', open && 'rotate-180')} />
                  )}
                </Button>
                {key === 'catalog' && open && (
                  <div id="species-menu" className="col-span-full ml-4 grid gap-1 border-l pl-3">
                    {speciesMenus.map((item) => (
                      <a
                        className="flex min-h-10 items-center rounded-lg px-3 hover:bg-muted aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
                        key={item.slug}
                        href={'/species/' + item.slug}
                        aria-current={active === item ? 'page' : undefined}
                        onClick={(event) => {
                          if (
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            event.altKey ||
                            event.button !== 0
                          )
                            return
                          event.preventDefault()
                          if (canLeave && !canLeave()) return
                          if (active === item) reset()
                          else navigateSpecies(item.slug)
                        }}
                      >
                        {t(item.en, item.zh)}
                      </a>
                    ))}
                  </div>
                )}
              </Fragment>
            ))}
          </nav>
          <Account {...{ collapsed, email, language, t }} logout={guarded(logout)} />
        </aside>
      )}
      <div>
        {email && (
          <header className="admin-ui flex min-h-14 flex-wrap items-center gap-3 border-b bg-background px-5 py-2">
            <Button
              variant="ghost"
              size="icon-lg"
              className="shrink-0"
              disabled={busy}
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-expanded={!collapsed}
              onClick={toggleSidebar}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <div className="flex min-w-0 flex-wrap items-center gap-1 border-l pl-3">
              <Button variant="ghost" disabled={busy} onClick={guarded(back)}>
                {t('Admin', '管理')}
              </Button>
              <ChevronRight className="size-4 text-muted-foreground" />
              {active && (
                <>
                  {t(en, zh)}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </>
              )}
              <Button variant="ghost" disabled={busy} onClick={guarded(reset)}>
                {active ? t(active.en, active.zh) : t(en, zh)}
              </Button>
              {detail && (
                <>
                  <ChevronRight className="size-4 text-muted-foreground" />
                  {detail}
                </>
              )}
            </div>
            <div className="ml-auto text-xs tabular-nums text-muted-foreground">{timestamp}</div>
            {actions}
          </header>
        )}
        {children}
      </div>
    </>
  )
}
