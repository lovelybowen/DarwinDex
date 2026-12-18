import '@darwindex/design/tokens.css'
import '@darwindex/design/fonts/www.css'
import '@darwindex/design/fonts/latin.css'
import './global.css'
import type { ReactNode } from 'react'

export const viewport = { viewportFit: 'cover' }
export const metadata = { title: 'DarwinDex' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
