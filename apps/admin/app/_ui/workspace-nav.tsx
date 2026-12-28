import { Fragment, useState } from 'react'
import { useDisclosure } from './disclosure'
import ui from './workspace.module.css'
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
  const { open, trigger, root, close, toggle, onKeyDown, onBlur } = useDisclosure<HTMLElement>()
  return (
    <footer ref={root} className={ui.account} onKeyDown={onKeyDown} onBlur={onBlur}>
      <button
        ref={trigger}
        className={ui.accountButton}
        onClick={toggle}
        aria-expanded={open}
        title={email}
      >
        <span>
          <span>{email}</span>
        </span>
        {collapsed ? (
          <svg width="18" height="18" fill="currentColor" aria-hidden>
            <path d="M6 1h6v2h1v4h-1v2H6V7H5V3h1zM4 11h10v2h2v4H2v-4h2z" />
          </svg>
        ) : (
          <svg className={ui.caret} width="12" height="8" fill="currentColor" aria-hidden>
            <path d="M0 6H2V4H4V2H8V4H10V6H12V8H8V6H6V4H6V6H4V8H0Z" />
          </svg>
        )}
      </button>
      {open && (
        <div className={ui.accountMenu}>
          {language(close)}
          <button className={ui.signOut} onClick={logout}>
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M9 2H2V16H9M7 9H16M11 5H13V7H15V11H13V13H11" />
            </svg>
            {t('Sign out', '退出登录')}
          </button>
        </div>
      )}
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
        <aside inert={busy} className={collapsed ? ui.collapsed : undefined}>
          <div className={ui.sidebarTop}>
            <div className="brand" role="img" aria-label="DarwinDex" />
            <button
              type="button"
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-expanded={!collapsed}
              onClick={toggleSidebar}
            >
              <svg width="20" height="20" fill="currentColor" aria-hidden>
                <path fillRule="evenodd" d="M0 2h20v16H0zM2 4v12h4V4zM8 4v12h10V4z" />
                <path
                  transform={collapsed ? 'translate(26 0) scale(-1 1)' : undefined}
                  d="M16 6h-3v2h-2v4h2v2h3v-2h-2V8h2z"
                />
              </svg>
            </button>
          </div>
          <nav aria-label={t('Workspace', '管理区')}>
            <h3>{t('Workspace', '管理区')}</h3>
            {sections.map(({ key, en, zh, icon }) => (
              <Fragment key={key}>
                {key === 'budgets' && <h3>{t('Administration', '管理设置')}</h3>}
                <button
                  title={collapsed ? t(en, zh) : undefined}
                  aria-current={section === key && key !== 'catalog' ? 'page' : undefined}
                  aria-expanded={key === 'catalog' ? open : undefined}
                  aria-controls={key === 'catalog' ? 'species-menu' : undefined}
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
                  <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
                    <path d={icon} />
                  </svg>
                  <span>{t(en, zh)}</span>
                  {key === 'catalog' && !collapsed && (
                    <svg
                      className={ui.disclosure}
                      width="14"
                      height="14"
                      viewBox="0 0 14 14"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path d="m3 5 4 4 4-4" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  )}
                </button>
                {key === 'catalog' && (
                  <div id="species-menu" className={ui.submenu} hidden={!open}>
                    {speciesMenus.map((item) => (
                      <a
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
          <header className="row">
            <div>
              <button disabled={busy} onClick={guarded(back)}>
                {t('Admin', '管理')}
              </button>{' '}
              / {active && <>{t(en, zh)} / </>}
              <button disabled={busy} onClick={guarded(reset)}>
                <b>{active ? t(active.en, active.zh) : t(en, zh)}</b>
              </button>
              {detail && ' / ' + detail}
            </div>
            {timestamp && <div>{timestamp}</div>}
            {actions}
          </header>
        )}
        {children}
      </div>
    </>
  )
}
