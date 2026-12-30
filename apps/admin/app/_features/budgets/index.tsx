import { utcStamp } from '../../_lib/stamp'
import { ReadError, Pending } from '../../_ui/read-state'
import { Button } from '../../_ui/base/button'
import { PageTitle } from '../../_ui/page-title'
import { scrollToContentStart } from '../../_lib/scroll'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { useState, useEffect } from 'react'
import ui from '../../_ui/workspace.module.css'
import { api } from '../auth'
import { Usage } from './usage'
import { Settings } from './settings'
import type { Summary } from './model'
import css from './budgets.module.css'

type View = 'scan' | 'limit' | 'catalog'
export function Budgets(props: WorkspaceProps & { settingsOpen?: boolean }) {
  const { t, lang, email, recheck, retry, settingsOpen: editing } = props
  const [view, setView] = useState<View>('scan')
  const [summary, setSummary] = useState<Summary>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const active = !!email
  useEffect(() => {
    if (!active || (editing && summary && !failed)) return
    let stopped = false
    async function load() {
      try {
        const { data, response } = await api.GET('/v1/admin/settings', {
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
    setRefresh((n) => n + 1)
    scrollToContentStart()
  }

  const views = [
    ['scan', t('Scan costs', '扫描费用')],
    ['limit', t('Scan limit', '扫描限额')],
    ['catalog', t('Catalog costs', '制作费用')],
  ] as const
  return (
    <main className={active ? ui.workspace : undefined} lang={lang}>
      <WorkspaceNav
        {...props}
        section={editing ? 'settings' : 'budgets'}
        busy={busy}
        reset={() => (editing ? scrollToContentStart() : go('scan'))}
      >
        <div className={ui.content}>
          {!active &&
            (retry ? (
              <Button variant="outline" onClick={retry}>
                {t('Retry', '重试')}
              </Button>
            ) : (
              t('Please wait…', '请稍候…')
            ))}
          {!active && !editing ? null : failed ? (
            <ReadError>
              {t('Unable to load budgets.', '预算加载失败。')}{' '}
              <Button variant="outline" onClick={() => setRefresh((n) => n + 1)}>
                {t('Retry', '重试')}
              </Button>
            </ReadError>
          ) : !summary ? (
            <Pending>{t('Please wait…', '请稍候…')}</Pending>
          ) : editing ? (
            <Settings
              active={active}
              summary={summary}
              update={setSummary}
              t={t}
              busy={busy}
              setBusy={setBusy}
              recheck={recheck}
            />
          ) : (
            <>
              <PageTitle title={t('Usage & Budget', '用量与预算')} />
              <nav className={css.tabs} aria-label={t('Usage & Budget', '用量与预算')}>
                {views.map(([key, label]) => (
                  <button key={key} aria-pressed={view === key} onClick={() => go(key)}>
                    {label}
                  </button>
                ))}
                <small className={css.reset}>
                  <time>{utcStamp(summary.asOf)} UTC</time> ·{' '}
                  {t('Resets at 00:00 UTC.', 'UTC 00:00 重置。')}
                </small>
              </nav>
              <Usage summary={summary} t={t} view={view} />
            </>
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
export { money, unitCost } from './model'
