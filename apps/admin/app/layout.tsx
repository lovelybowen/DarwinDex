import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/field.css'
import '@darwindex/design/fonts/latin.css'
import './style.css'
import type { ReactNode } from 'react'

export const metadata = { title: 'DarwinDex Admin', robots: { index: false } }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
