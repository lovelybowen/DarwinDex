import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/www.css'
import '@darwindex/design/fonts/latin.css'
import './global.css'
import { cookies, headers } from 'next/headers'
import { LanguageProvider } from './_ui/language'
import type { ReactNode } from 'react'

export const viewport = { viewportFit: 'cover' }
export const metadata = { title: 'DarwinDex' }

export default async function Layout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get('darwindex_language')?.value
  const chinese =
    saved === 'zh' || (saved !== 'en' && /^zh/i.test((await headers()).get('accept-language') ?? ''))
  return (
    <html lang={chinese ? 'zh-CN' : 'en'}>
      <body>
        <LanguageProvider chinese={chinese}>{children}</LanguageProvider>
      </body>
    </html>
  )
}
