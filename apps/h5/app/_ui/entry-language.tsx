'use client'

import { createContext, type ReactNode } from 'react'

// Keep the server-rendered language through hydration and session changes.
export const EntryLanguage = createContext<'en' | 'zh-CN'>('en')

export function LanguageProvider({
  language,
  children,
}: {
  language: 'en' | 'zh-CN'
  children: ReactNode
}) {
  return <EntryLanguage.Provider value={language}>{children}</EntryLanguage.Provider>
}
