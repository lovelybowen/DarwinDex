import type { ReactNode } from 'react'
import ui from './workspace.module.css'

export function ActionBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <footer className={`${ui.actionBar} ${className}`}>{children}</footer>
}
