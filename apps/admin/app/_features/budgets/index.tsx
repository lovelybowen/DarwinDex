import { useState, useEffect } from 'react'
import ui from '../../_ui/workspace.module.css'
import { api } from '../auth'
import { Usage } from './usage'
import { Settings } from './settings'
import type { Summary, Translate } from './model'
import css from './budgets.module.css'

type View = 'scan' | 'limit' | 'catalog' | 'settings'
export function Budgets({
  t,
  lang,
  language,
  email,
  back,
  logout,
  recheck,
  retry,
  settingsOpen,
}: {
  settingsOpen?: boolean
  t: Translate
  lang: string
  language: React.ReactNode
  email?: string
  back: () => void
  logout: () => void
  recheck: () => void
  retry?: () => void
}) {
  const [view, setView] = useState<View>(settingsOpen ? 'settings' : 'scan')
  const [summary, setSummary] = useState<Summary>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const usage = t('Usage & Budget', '用量与预算')
  const settings = t('Settings', '设置')
  const editing = view === 'settings'
  const active = !!email
  useEffect(() => {
    if (!active || (editing && summary)) return
    let stopped = false
    async function load() {
      try {
        const { data, response } = await api.GET('/v1/admin/budgets', {
          signal: AbortSignal.timeout(10000),
        })
        if (stopped) return
        if (response.status === 401 || response.status === 403) return recheck()
        if (data) {
          setSummary(data)
          setFailed(false)
        } else setFailed(true)
      } catch {
        if (!stopped) setFailed(true)
      }
    }
    void load()
    const timer = editing ? undefined : setInterval(load, 30000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [active, editing, refresh])
  function go(next: View) {
    setView(next)
    if (next !== 'settings') setRefresh((n) => n + 1)
    window.scrollTo(0, 0)
  }

  const title =
    view === 'scan'
      ? usage
      : view === 'catalog'
        ? t('Catalog production', '物种制作')
        : summary?.scan.limited
          ? t('New scans paused', '新扫描已暂停')
          : t('Scan limit', '扫描限额')
  const catalog = () => go('catalog')
  return (
    <main className={active ? ui.workspace : undefined} lang={lang}>
      {active && (
        <aside>
          <div className="brand" role="img" aria-label="DarwinDex" />
          <h3>{t('Workspace', '管理区')}</h3>
          <button className={css.inactive} disabled={busy} onClick={back}>
            {t('Admin workspace', '管理首页')}
          </button>
          <h3>{t('Administration', '管理设置')}</h3>
          <button className={editing ? css.inactive : ''} disabled={busy} onClick={() => go('scan')}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path d="M2 3H16V15H2ZM2 7H16M5 10H9" />
            </svg>
            {usage}
          </button>
          <button
            className={!editing ? css.inactive : ''}
            disabled={busy || failed || !summary}
            onClick={() => go('settings')}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path d="M2 5H16M2 13H16M5 2V8M13 10V16" />
            </svg>
            {settings}
          </button>
          <footer>
            {email}
            <small>{t('Administrator', '管理员')}</small>
          </footer>
        </aside>
      )}
      <div>
        {active && (
          <header className="row">
            <div>
              <button disabled={busy} onClick={back}>
                {t('Admin', '管理')}
              </button>{' '}
              / <b>{editing ? settings : usage}</b>
            </div>
            <div>
              {summary && new Date(summary.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'}{' '}
              {language}
              <button disabled={busy} onClick={logout}>
                {t('Sign out', '退出登录')}
              </button>
            </div>
          </header>
        )}
        <div className={ui.content}>
          {!active &&
            (retry ? (
              <button onClick={retry}>{t('Retry', '重试')}</button>
            ) : (
              t('Please wait…', '请稍候…')
            ))}
          {!active && !editing ? null : failed ? (
            <div role="alert">
              {t('Unable to load budgets.', '预算加载失败。')}{' '}
              <button onClick={() => setRefresh((n) => n + 1)}>{t('Retry', '重试')}</button>
            </div>
          ) : !summary ? (
            t('Please wait…', '请稍候…')
          ) : view === 'settings' ? (
            <Settings
              active={active}
              summary={summary}
              update={setSummary}
              t={t}
              back={() => go('scan')}
              busy={busy}
              setBusy={setBusy}
              recheck={recheck}
            />
          ) : (
            <>
              <div className="row">
                <div>
                  <h1>{title}</h1>
                  <p className={css.subtitle}>
                    {summary.day.slice(5)} ·{' '}
                    {view === 'catalog'
                      ? t('Independent daily budget', '制作日预算')
                      : t(
                          'Player scans · Identification & illustration',
                          '玩家扫描 · 识别与个体插画',
                        )}{' '}
                    · {t('Resets at 00:00 UTC.', 'UTC 00:00 重置。')}
                  </p>
                </div>
                <div className={css.actions}>
                  {view === 'scan' ? (
                    <>
                      <button className={ui.secondary} onClick={() => go('limit')}>
                        {t('Scan limit', '扫描限额')}
                      </button>
                      <button className={ui.secondary} onClick={catalog}>
                        {t('Catalog costs', '制作费用')}
                      </button>
                    </>
                  ) : (
                    <button className={ui.secondary} onClick={() => go('scan')}>
                      {t('Back to budget', '返回预算')}
                    </button>
                  )}
                  <button className={ui.secondary} onClick={() => go('settings')}>
                    {t('Budget settings', '预算设置')}
                  </button>
                </div>
              </div>
              <Usage summary={summary} t={t} view={view} catalog={catalog} />
            </>
          )}
        </div>
      </div>
    </main>
  )
}
export { money, unitCost } from './model'
