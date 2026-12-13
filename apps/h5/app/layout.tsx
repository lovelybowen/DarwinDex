import '@darwindex/design/tokens.css'
import './global.css'
import type { ReactNode } from 'react'

export const metadata = { title: 'DarwinDex' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
