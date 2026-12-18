import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/field.css'
import '@darwindex/design/fonts/latin.css'
import './global.css'
import type { ReactNode } from 'react'

export const viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' } as const

export const metadata = { title: 'DarwinDex' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
