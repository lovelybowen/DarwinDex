import { Fragment } from 'react'
import { useDisclosure } from './disclosure'
import ui from './workspace.module.css'
import { sections, type Section } from '../_lib/sections'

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
  email,
  language,
  logout,
  t,
}: Pick<WorkspaceProps, 'email' | 'language' | 'logout' | 't'>) {
  const { open, trigger, root, close, toggle, onKeyDown, onBlur } = useDisclosure<HTMLElement>()
  return (
    <footer ref={root} className={ui.account} onKeyDown={onKeyDown} onBlur={onBlur}>
      <button ref={trigger} className={ui.accountButton} onClick={toggle} aria-expanded={open}>
        <span>
          <span title={email}>{email}</span>
          <small>{t('Administrator', '管理员')}</small>
        </span>
        <svg width="12" height="8" fill="currentColor" aria-hidden>
          <path d="M0 6H2V4H4V2H8V4H10V6H12V8H8V6H6V4H6V6H4V8H0Z" />
        </svg>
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
  reset,
  busy,
  detail,
  timestamp,
  children,
}: Pick<WorkspaceProps, 't' | 'back' | 'email' | 'language' | 'logout' | 'navigate'> & {
  section: Section
  reset: () => void
  busy?: boolean
  detail?: string
  timestamp?: string
  children: React.ReactNode
}) {
  const { en, zh } = sections.find(({ key }) => key === section)!
  return (
    <>
      {email && (
        <aside inert={busy}>
          <div className="brand" role="img" aria-label="DarwinDex" />
          <nav aria-label={t('Workspace', '管理区')}>
            <h3>{t('Workspace', '管理区')}</h3>
            {sections.map(({ key, en, zh, icon }) => (
              <Fragment key={key}>
                {key === 'budgets' && <h3>{t('Administration', '管理设置')}</h3>}
                <button
                  aria-current={section === key ? 'page' : undefined}
                  onClick={section === key ? reset : key === 'dashboard' ? back : () => navigate(key)}
                >
                  <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
                    <path d={icon} />
                  </svg>
                  {t(en, zh)}
                </button>
              </Fragment>
            ))}
          </nav>
          <Account {...{ email, language, logout, t }} />
        </aside>
      )}
      <div>
        {email && (
          <header className="row">
            <div>
              <button disabled={busy} onClick={back}>
                {t('Admin', '管理')}
              </button>{' '}
              /{' '}
              <button disabled={busy} onClick={reset}>
                <b>{t(en, zh)}</b>
              </button>
              {detail && ' / ' + detail}
            </div>
            {timestamp && <div>{timestamp}</div>}
          </header>
        )}
        {children}
      </div>
    </>
  )
}
