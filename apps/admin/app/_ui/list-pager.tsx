import type { WorkspaceProps } from './workspace-nav'
import ui from './workspace.module.css'

type Props = {
  t: WorkspaceProps['t']
  className?: string
  first: number
  count: number
  total: number
  previous?: () => void
  next?: () => void
}

export function ListPager({ t, className = '', first, count, total, previous, next }: Props) {
  return (
    <nav className={'row ' + className} aria-label={t('Pagination', '分页')}>
      <span>
        {t('Showing ', '显示 ')}
        {count ? first + 1 : 0}–{count ? first + count : 0}
        {t(' of ', ' / ')}
        {total}
      </span>
      <div className="row">
        <button type="button" className={ui.secondary} disabled={!previous} onClick={previous}>
          {t('Previous', '上一页')}
        </button>
        <button type="button" className={ui.secondary} disabled={!next} onClick={next}>
          {t('Next', '下一页')}
        </button>
      </div>
    </nav>
  )
}
