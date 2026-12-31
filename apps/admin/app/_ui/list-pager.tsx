import type { WorkspaceProps } from './workspace-nav'
import { utcStamp } from '../_lib/stamp'
import styles from './patterns.module.css'
import { Button } from './base/button'

type Props = {
  t: WorkspaceProps['t']
  asOf?: string
  first: number
  count: number
  total: number
  previous?: () => void
  next?: () => void
}

export function ListPager({ t, asOf, first, count, total, previous, next }: Props) {
  return (
    <nav className={styles.pager} aria-label={t('Pagination', '分页')}>
      <span>
        {t('Showing ', '显示 ')}
        {count ? first + 1 : 0}–{count ? first + count : 0}
        {t(' of ', ' / ')}
        {total}
        {asOf && (
          <small>
            <time dateTime={asOf}>
              {t('Updated ', '更新于 ')}
              {utcStamp(asOf)} UTC
            </time>
          </small>
        )}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" disabled={!previous} onClick={previous}>
          {t('Previous', '上一页')}
        </Button>
        <Button variant="outline" disabled={!next} onClick={next}>
          {t('Next', '下一页')}
        </Button>
      </div>
    </nav>
  )
}
