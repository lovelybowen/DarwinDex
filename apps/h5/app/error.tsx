'use client'

import { useContext, useEffect, useState } from 'react'
import { EntryLanguage, LanguageProvider } from './_ui/entry-language'
import { Recovery } from './_ui/recovery'

export default function Fallback() {
  const [language, setLanguage] = useState(useContext(EntryLanguage))
  useEffect(() => {
    setLanguage(document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en')
  }, [])
  return (
    <LanguageProvider language={language}>
      <Recovery kind="broken" />
    </LanguageProvider>
  )
}
