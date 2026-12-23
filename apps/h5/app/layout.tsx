import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/field.css'
import '@darwindex/design/fonts/latin.css'
import './global.css'
import { cookies, headers } from 'next/headers'
import { LanguageProvider } from './_ui/entry-language'
import type { ReactNode } from 'react'

export const viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' } as const

export const metadata = { title: 'DarwinDex' }

export default async function Layout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get('darwindex_language')?.value
  const chinese =
    saved === 'zh' || (saved !== 'en' && /^zh/i.test((await headers()).get('accept-language') ?? ''))
  const language = chinese ? 'zh-CN' : 'en'
  return (
    <html lang={language}>
      <body>
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  )
}
