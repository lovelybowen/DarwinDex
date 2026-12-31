import { ArrowLeft, CalendarDays, ChevronDown } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '../../_ui/base/popover'
import { ReadError, Pending } from '../../_ui/read-state'
import { scrollToContentStart } from '../../_lib/scroll'
import { Button } from '../../_ui/base/button'
import { useEffect, useRef, useState } from 'react'
import { api } from '../auth'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { stamp } from '../../_lib/stamp'
import ui from '../../_ui/workspace.module.css'
import css from './dashboard.module.css'
import { type DashboardData, type Destination, type ReportView, BudgetAlerts } from './metrics'
import { Overview } from './overview'
import { Report } from './reports'

type Props = Omit<WorkspaceProps, 'back' | 'retry'>
type Days = '7' | '30'

export function Dashboard(props: Props) {
  const { t, lang, recheck, navigate } = props
  const [page, setPage] = useState<Destination>({ view: 'home' })
  const [days, setDays] = useState<Days>('7')
  const [result, show] = useState<DashboardData | 'failed'>()
  const [revision, reload] = useState(0)
  const action = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const { data, response } = await api.GET('/v1/admin/dashboard/growth', {
          params: { query: { days } },
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
        })
        if (request.signal.aborted) return
        if (response.status === 401 || response.status === 403) return recheck()
        show(data ?? 'failed')
      } catch {
        if (!request.signal.aborted) show('failed')
      }
    }
    void load()
    return () => request.abort()
  }, [days, revision])

  function period(next: Days) {
    if (days !== next) {
      show(undefined)
      setDays(next)
    }
  }
  function go(next: Destination) {
    if (next.view === 'home') period('7')
    if (page.view === 'home' || next.view === 'home')
      requestAnimationFrame(() => action.current?.focus())
    setPage(next)
    scrollToContentStart()
  }
  function refresh() {
    go({ view: 'home' })
    show(undefined)
    reload((n) => n + 1)
  }

  const report = result === 'failed' ? undefined : result
  const full = t('Full reports', '完整报表')
  const home = page.view === 'home'
  const tabs: [ReportView, string][] = [
    [{ view: 'players', field: 'players' }, t('Player growth', '玩家增长')],
    [{ view: 'scans', field: 'scans' }, t('Scan usage', '扫描使用')],
    [{ view: 'saves' }, t('Saves', '收藏表现')],
    [{ view: 'cost', field: 'settled' }, t('Costs & budgets', '费用与预算')],
  ]
  return (
    <main lang={lang} className={ui.workspace + ' ' + css.dashboard}>
      <WorkspaceNav
        {...props}
        section="dashboard"
        back={refresh}
        reset={refresh}
        detail={home ? undefined : full}
      >
        <div className={css.content}>
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {report && (
              <time
                dateTime={report.asOf}
                className="inline-flex items-center gap-2 text-sm text-muted-foreground"
              >
                <CalendarDays size={16} />
                {stamp(report.asOf, true, lang)} UTC
              </time>
            )}
            {home ? (
              <Popover>
                <PopoverTrigger ref={action} render={<Button />}>
                  {full}
                  <ChevronDown />
                </PopoverTrigger>
                <PopoverContent align="end" aria-label={full} className="w-52 gap-1 p-1.5">
                  {tabs.map(([tab, label]) => (
                    <Button
                      key={tab.view}
                      variant="ghost"
                      className="h-10 justify-start"
                      onClick={() => go(tab)}
                    >
                      {label}
                    </Button>
                  ))}
                </PopoverContent>
              </Popover>
            ) : (
              <Button
                ref={action}
                className="order-first mr-auto"
                variant="ghost"
                onClick={() => go({ view: 'home' })}
              >
                <ArrowLeft />
                {t('Back to overview', '返回概览')}
              </Button>
            )}
          </div>
          {report && <BudgetAlerts r={report} t={t} navigate={navigate} />}
          {!home && (
            <nav className={css.tabs} aria-label={t('Reports', '报表')}>
              {tabs.map(([tab, label]) => (
                <button key={tab.view} aria-pressed={page.view === tab.view} onClick={() => go(tab)}>
                  {label}
                </button>
              ))}
              <div className={css.period}>
                {(['7', '30'] as const).map((value) => (
                  <button key={value} aria-pressed={days === value} onClick={() => period(value)}>
                    {value}
                    {t(' days', ' 天')}
                  </button>
                ))}
              </div>
            </nav>
          )}
          {result === 'failed' ? (
            <ReadError>
              {t('Unable to load dashboard.', '运营概览加载失败。')}{' '}
              <Button
                variant="outline"
                onClick={() => {
                  show(undefined)
                  reload((n) => n + 1)
                }}
              >
                {t('Retry', '重试')}
              </Button>
            </ReadError>
          ) : !report ? (
            <Pending>{t('Please wait…', '请稍候…')}</Pending>
          ) : home ? (
            <Overview r={report} t={t} lang={lang} go={go} />
          ) : (
            <Report
              key={page.view}
              r={report}
              t={t}
              lang={lang}
              page={page}
              select={setPage}
              navigate={navigate}
            />
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
