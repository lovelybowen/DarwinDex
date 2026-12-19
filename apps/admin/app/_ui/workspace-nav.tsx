import ui from './workspace.module.css'
export type WorkspaceProps = {
  t: (en: string, zh: string) => string
  lang: string
  language: React.ReactNode
  email?: string
  back: () => void
  logout: () => void
  navigate: (
    page: 'catalog' | 'budgets' | 'feedback' | 'scans' | 'players' | 'settings' | 'activity',
  ) => void
  recheck: () => void
  retry?: () => void
}
export function WorkspaceNav({
  t,
  back,
  email,
  navigate,
  reset,
  dashboard,
  activity,
  users,
  scans,
  administration,
  busy,
}: Pick<WorkspaceProps, 't' | 'back' | 'email' | 'navigate'> & {
  reset: () => void
  dashboard?: boolean
  activity?: boolean
  users?: boolean
  scans?: boolean
  administration?: React.ReactNode
  busy?: boolean
}) {
  const feedback = !users && !scans && !administration && !dashboard && !activity
  return (
    <aside inert={busy}>
      <div className="brand" role="img" aria-label="DarwinDex" />
      <h3>{t('Workspace', '管理区')}</h3>
      <button
        className={dashboard ? undefined : ui.inactive}
        aria-current={dashboard ? 'page' : undefined}
        onClick={back}
      >
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M2 2H7V7H2ZM10 2H15V7H10ZM2 10H7V15H2ZM10 10H15V15H10Z" />
        </svg>
        {dashboard || activity ? t('Dashboard', '运营概览') : t('Admin workspace', '管理首页')}
      </button>
      {!feedback && (
        <button
          aria-current={users ? 'page' : undefined}
          className={users ? undefined : ui.inactive}
          onClick={users ? reset : () => navigate('players')}
        >
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M4 2H9V7H4ZM2 16V11H11V16M12 3H15V7H12M13 11H17V16" />
          </svg>
          {t('Users', '用户')}
        </button>
      )}
      {!feedback && (
        <button
          aria-current={scans ? 'page' : undefined}
          className={scans ? undefined : ui.inactive}
          onClick={scans ? reset : () => navigate('scans')}
        >
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 6V3H6V1H12V3H16V15H2ZM6 7H12V12H6Z" />
          </svg>
          {t('Scans', '扫描')}
        </button>
      )}
      <button className={ui.inactive} onClick={() => navigate('catalog')}>
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M1 3H6L9 5L12 3H17V15H12L9 17L6 15H1ZM9 5V17" />
        </svg>
        {t('Species', '物种')}
      </button>
      <button
        aria-current={!feedback ? undefined : 'page'}
        className={!feedback ? ui.inactive : undefined}
        onClick={() => (!feedback ? navigate('feedback') : reset())}
      >
        <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
          <path d="M2 2H16V13H6L2 17ZM5 6H13M5 9H10" />
        </svg>
        {t('Feedback', '反馈')}
      </button>
      <h3>{t('Administration', '管理设置')}</h3>
      {administration ?? (
        <button className={ui.inactive} onClick={() => navigate('budgets')}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 3H16V15H2ZM2 7H16M5 10H9" />
          </svg>
          {t('Usage & Budget', '用量与预算')}
        </button>
      )}
      {(dashboard || activity) && (
        <button className={ui.inactive} onClick={() => navigate('settings')}>
          <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 5H16M2 13H16M5 2V8M13 10V16" />
          </svg>
          {t('Settings', '设置')}
        </button>
      )}
      <ActivityLink t={t} open={activity ? reset : () => navigate('activity')} active={activity} />
      <footer>
        {email}
        <small>{t('Administrator', '管理员')}</small>
      </footer>
    </aside>
  )
}

export function ActivityLink({
  t,
  open,
  active,
  disabled,
}: {
  t: WorkspaceProps['t']
  open: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={active ? undefined : ui.inactive}
      disabled={disabled}
      onClick={open}
    >
      <svg width="18" height="18" fill="none" stroke="currentColor" aria-hidden>
        <path d="M4 2H14V16H4ZM6 5H12M6 8H12M6 11H10" />
      </svg>
      {t('Activity Logs', '操作日志')}
    </button>
  )
}
