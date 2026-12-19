import { useEffect, useState } from 'react'
import type { Receipt } from './collection-client'

export function useSavedNotice(ready: boolean, english: boolean) {
  const [saved, setSaved] = useState<Receipt>()
  useEffect(() => {
    if (!saved || !ready) return
    const timer = setTimeout(() => setSaved(undefined), 4000)
    return () => clearTimeout(timer)
  }, [saved, ready])
  if (!saved) return [undefined, setSaved] as const
  const label = english ? 'Saved to Dex' : '已保存到图鉴'
  const name = saved.commonName[english ? 'en' : 'zh']
  const xp = saved.dailyXp > 0 ? ' +' + saved.dailyXp + '\u00a0XP' : ''
  return [`${label} · ${name} ×${saved.copies}${xp}`, setSaved] as const
}
