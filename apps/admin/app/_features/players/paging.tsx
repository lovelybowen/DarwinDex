import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'
export function Paging({
  data,
  t,
  history,
  go,
}: {
  data: { first: number; total: number; items: { cursor: string }[] }
  t: WorkspaceProps['t']
  history: string[]
  go: (history: string[]) => void
}) {
  const first = data.first
  const next = first + data.items.length < data.total ? data.items.at(-1)?.cursor : undefined
  return (
    <div className={'row ' + css.paging}>
      <span>
        {t('Showing ', '显示 ')}
        {data.items.length ? first + 1 : 0}-{data.items.length ? first + data.items.length : 0}
        {t(' of ', ' / ')}
        {data.total}
      </span>
      <div className="row">
        <button
          className={ui.secondary}
          disabled={!history.length}
          onClick={() => go(history.slice(0, -1))}
        >
          {t('Previous', '上一页')}
        </button>
        <button className={ui.secondary} disabled={!next} onClick={() => next && go([...history, next])}>
          {t('Next', '下一页')}
        </button>
      </div>
    </div>
  )
}
