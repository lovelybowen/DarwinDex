import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { api } from '../auth'
import type { Editing } from './editing'
import type { Translate } from './identity'
import { Button } from '../../_ui/base/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../_ui/base/popover'
import { Info } from 'lucide-react'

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
  return <Info aria-hidden size={16} />
}
export function Finders({ t }: { t: Translate }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="sm" className="px-0" />}>
        {t('Finders', '发现人数')}
        <InfoIcon />
      </PopoverTrigger>
      <PopoverContent role="tooltip" className="max-w-[90vw]">
        <b>{t('Unique finders', '独立发现人数')}</b>
        {t(
          'Count each account once at its first valid save. Deleting a card and collecting again never adds another finder.',
          '每个账号仅统计首次有效入鉴。删卡重收仍只算一人。',
        )}
      </PopoverContent>
    </Popover>
  )
}
