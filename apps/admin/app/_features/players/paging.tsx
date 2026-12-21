import { ListPager } from '../../_ui/list-pager'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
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
    <ListPager
      t={t}
      className={css.paging}
      first={first}
      count={data.items.length}
      total={data.total}
      previous={history.length ? () => go(history.slice(0, -1)) : undefined}
      next={next ? () => go([...history, next]) : undefined}
    />
  )
}
