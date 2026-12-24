'use client'

import '@darwindex/design/tokens.css'
import './global.css'
import { useEffect, useState } from 'react'
import { LanguageProvider } from './_ui/entry-language'
import { Recovery } from './_ui/recovery'

export default function GlobalError() {
  const [language, setLanguage] = useState<'zh-CN' | 'en'>('en')
  useEffect(() => {
    let chinese = /^zh/i.test(navigator.language)
    try {
      const saved = document.cookie.match(/(?:^|;\s*)darwindex_language=(zh|en)(?:;|$)/)?.[1]
      if (saved) chinese = saved === 'zh'
    } catch {
      // The fallback must also work when access to cookies is blocked.
    }
    setLanguage(chinese ? 'zh-CN' : 'en')
  }, [])
  return (
    <html lang={language}>
      <body>
        <title>DarwinDex</title>
        <LanguageProvider language={language}>
          <Recovery kind="broken" />
        </LanguageProvider>
      </body>
    </html>
  )
}
