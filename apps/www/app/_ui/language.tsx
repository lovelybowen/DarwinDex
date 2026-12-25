'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { prefersChinese, saveLanguage } from '@darwindex/design/language'

const InitialChinese = createContext(false)

export function LanguageProvider({ chinese, children }: { chinese: boolean; children: ReactNode }) {
  return <InitialChinese.Provider value={chinese}>{children}</InitialChinese.Provider>
}

export function useLanguage() {
  const initial = useContext(InitialChinese)
  const [zh, setZh] = useState(initial)

  useEffect(() => {
    const sync = () => setZh(prefersChinese())
    sync()
    window.addEventListener('pageshow', sync)
    return () => window.removeEventListener('pageshow', sync)
  }, [])

  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-CN' : 'en'
  }, [zh])

  function choose(chinese: boolean) {
    saveLanguage(chinese ? 'zh' : 'en')
    setZh(chinese)
  }

  return { zh, choose }
}
