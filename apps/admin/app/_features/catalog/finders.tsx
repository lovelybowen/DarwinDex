import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import type { Editing } from './editing'
import type { Translate } from './identity'
import styles from './finders.module.css'

type Row = components['schemas']['RaritySuggestion']

export function useCounts(editing: Editing) {
  const [rows, setRows] = useState<Row[]>()
  function refresh() {
    editing.request(async (signal) => {
      const result = await api.GET('/v1/admin/rarity-suggestions', { signal })
      if (!result.data) return editing.failed(result.response.status)
      setRows(result.data)
    })
  }
  useEffect(() => {
    setRows(undefined)
    refresh()
  }, [])
  return rows
}

export function InfoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path fill="currentColor" d="M9 5h2v2H9zM8 9h3v4h1v1.5H8V13h1v-2.5H8z" />
    </svg>
  )
}

export function Finders({ t }: { t: Translate }) {
  return (
    <>
      <button
        type="button"
        className={styles.tip}
        popoverTarget="finder-rule"
        aria-describedby="finder-rule"
      >
        {t('Finders', '发现人数')}
        <InfoIcon />
      </button>
      <span role="tooltip" className={styles.rule} id="finder-rule" popover="auto">
        <b>{t('Unique finders', '独立发现人数')}</b>
        {t(
          'Count each account once at its first valid save. Deleting a card and collecting again never adds another finder.',
          '每个账号仅统计首次有效入鉴。删卡重收仍只算一人。',
        )}
      </span>
    </>
  )
}
