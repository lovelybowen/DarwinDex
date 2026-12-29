import { Dialog, DialogContent, DialogTitle, DialogClose } from './base/dialog'
import { PageTitle } from './page-title'
import { MenuSearch } from './menu-search'
import ui from './workspace.module.css'
import { Fragment, useEffect, useState } from 'react'
import { Account, type AccountProps } from './account'
import { Button } from './base/button'
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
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

export type WorkspaceProps = AccountProps & {
  lang: string
  back: () => void
  navigate: (page: Exclude<Section, 'dashboard'>) => void
  recheck: () => void
  retry?: () => void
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
  const [drawer, setDrawer] = useState(false)
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)')
    const close = () => setDrawer(false)
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])
  const guarded = (go: () => void) => () => {
    if (!canLeave || canLeave()) {
      setDrawer(false)
      go()
    }
  }
  const { en, zh } = sections.find(({ key }) => key === section)!
  const [compact, setCollapsed] = useState(() => {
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
  const collapsed = compact && !drawer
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
  function select(key: Section) {
    if (key === 'catalog') return toggleSpecies()
    guarded(section === key ? reset : key === 'dashboard' ? back : () => navigate(key))()
  }
  function visit(slug: SpeciesMenu) {
    guarded(() => {
      if (active?.slug === slug) reset()
      else navigateSpecies(slug)
    })()
  }
  const menu = (
    <>
      <div className="flex h-16 shrink-0 items-center px-3">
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
        className="grid grid-cols-1 min-h-0 gap-1 overflow-y-auto py-1"
      >
        {sections.map(({ key, en, zh, icon: Icon }) => (
          <Fragment key={key}>
            {!collapsed && (key === 'dashboard' || key === 'budgets') && (
              <div className="col-span-full px-3 pt-6 pb-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                {key === 'dashboard' ? t('Workspace', '管理区') : t('Administration', '管理设置')}
              </div>
            )}
            <Button
              variant="ghost"
              className={cn(
                'w-full min-h-11 h-auto gap-3 rounded-xl px-3 py-2 text-left whitespace-normal text-[15px] [&_svg]:size-5',
                collapsed ? 'px-0' : 'justify-start',
                section === key &&
                  'bg-accent text-primary hover:bg-accent hover:text-primary aria-expanded:bg-accent aria-expanded:text-primary',
              )}
              title={collapsed ? t(en, zh) : undefined}
              aria-current={section === key && key !== 'catalog' ? 'page' : undefined}
              aria-expanded={key === 'catalog' ? open : undefined}
              aria-controls={key === 'catalog' && open ? 'species-menu' : undefined}
              onClick={() => select(key)}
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
                    className="flex min-h-10 items-center rounded-lg px-3 hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:text-primary"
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
                      visit(item.slug)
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
    </>
  )
  return (
    <>
      {email && (
        <>
          {!drawer && (
            <aside inert={busy} className={cn(ui.sidebar, compact && ui.compact)}>
              {menu}
            </aside>
          )}
          <Dialog open={drawer && !busy} onOpenChange={setDrawer}>
            <DialogContent
              showCloseButton={false}
              className="top-0 left-0 flex h-dvh max-h-none w-72 max-w-[88vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none pt-1 sm:max-w-72"
            >
              <DialogTitle className="sr-only">{t('Workspace', '管理区')}</DialogTitle>
              <DialogClose
                aria-label={t('Close', '关闭')}
                render={<Button variant="ghost" size="icon" className="absolute right-3 top-5" />}
              >
                <X />
              </DialogClose>
              {menu}
            </DialogContent>
          </Dialog>
        </>
      )}
      <div className={ui.frame} data-workspace-scroll="">
        {email && (
          <header inert={busy} className={cn(ui.header, section === 'dashboard' && ui.dashboardHeader)}>
            <Button
              variant="ghost"
              size="icon-lg"
              className="min-[1024px]:hidden"
              disabled={busy}
              aria-label={t('Open menu', '打开菜单')}
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              className="hidden shrink-0 min-[1024px]:inline-flex"
              disabled={busy}
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-expanded={!collapsed}
              onClick={toggleSidebar}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <div className="hidden min-w-0 items-center gap-1 overflow-hidden border-l pl-3 lg:flex">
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
                  <span className="max-w-36 truncate" title={detail}>
                    {detail}
                  </span>
                </>
              )}
            </div>
            {section === 'dashboard' && (
              <div className={ui.reportActions}>
                {timestamp && (
                  <time className="inline-flex items-center gap-2">
                    <CalendarDays size={16} />
                    {timestamp}
                  </time>
                )}
                {actions}
              </div>
            )}
            <div
              className={cn(
                'flex shrink-0 items-center gap-3',
                section === 'dashboard' ? 'max-[1320px]:ml-auto' : 'ml-auto',
              )}
            >
              {section !== 'dashboard' && timestamp && (
                <time className="hidden text-xs text-muted-foreground min-[1240px]:block">
                  {timestamp}
                </time>
              )}
              <MenuSearch t={t} disabled={busy} select={select} visit={visit} />
              <div className="border-l pl-3">
                <Account {...{ email, language, t }} logout={guarded(logout)} />
              </div>
            </div>
          </header>
        )}
        {email && section === 'dashboard' && <PageTitle title={detail ?? t(en, zh)} />}
        {children}
      </div>
    </>
  )
}
