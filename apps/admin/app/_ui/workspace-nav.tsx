import ui from './workspace.module.css'
export type WorkspaceProps = {
  t: (en: string, zh: string) => string
  lang: string
  language: React.ReactNode
  email?: string
  back: () => void
  logout: () => void
  navigate: (page: 'catalog' | 'budgets' | 'feedback') => void
  recheck: () => void
  retry?: () => void
}
export function WorkspaceNav({
  t,
  back,
  email,
  navigate,
  reset,
  users,
}: Pick<WorkspaceProps, 't' | 'back' | 'email' | 'navigate'> & { reset: () => void; users?: boolean }) {
  return (
    <aside>
      <div className="brand" role="img" aria-label="DarwinDex" />
      <h3>{t('Workspace', '管理区')}</h3>
      <button className={ui.inactive} onClick={back}>
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M2 2H7V7H2ZM10 2H15V7H10ZM2 10H7V15H2ZM10 10H15V15H10Z" />
        </svg>
        {t('Admin workspace', '管理首页')}
      </button>
      {users && (
        <button aria-current="page" onClick={reset}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M4 2H9V7H4ZM2 16V11H11V16M12 3H15V7H12M13 11H17V16" />
          </svg>
          {t('Users', '用户')}
        </button>
      )}
      <button className={ui.inactive} onClick={() => navigate('catalog')}>
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M1 3H6L9 5L12 3H17V15H12L9 17L6 15H1ZM9 5V17" />
        </svg>
        {t('Species', '物种')}
      </button>
      <button
        aria-current={users ? undefined : 'page'}
        className={users ? ui.inactive : undefined}
        onClick={() => (users ? navigate('feedback') : reset())}
      >
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M2 2H16V13H6L2 17ZM5 6H13M5 9H10" />
        </svg>
        {t('Feedback', '反馈')}
      </button>
      <h3>{t('Administration', '管理设置')}</h3>
      <button className={ui.inactive} onClick={() => navigate('budgets')}>
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M2 3H16V15H2ZM2 7H16M5 10H9" />
        </svg>
        {t('Usage & Budget', '用量与预算')}
      </button>
      <footer>
        {email}
        <small>{t('Administrator', '管理员')}</small>
      </footer>
    </aside>
  )
}
