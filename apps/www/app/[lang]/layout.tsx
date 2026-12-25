import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/www.css'
import '@darwindex/design/fonts/latin.css'
import '../global.css'
import { LanguageProvider } from '../_ui/language'
import type { ReactNode } from 'react'

export const viewport = { viewportFit: 'cover' }
export const metadata = { title: 'DarwinDex' }

export const dynamicParams = false

export function generateStaticParams() {
  return [{ lang: 'zh' }, { lang: 'en' }]
}

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const chinese = (await params).lang === 'zh'
  return (
    <html lang={chinese ? 'zh-CN' : 'en'}>
      <body>
        <LanguageProvider chinese={chinese}>{children}</LanguageProvider>
      </body>
    </html>
  )
}
