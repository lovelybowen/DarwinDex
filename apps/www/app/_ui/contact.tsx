import { useState } from 'react'
import { supportEmail as email } from '@darwindex/ui/privacy'
import s from './contact.module.css'

export function Contact({ zh, icon = false }: { zh: boolean; icon?: boolean }) {
  const [dismissed, setDismissed] = useState(false)
  const label = zh ? '联系我们' : 'Contact Us'
  if (!icon) return <a href={'mailto:' + email}>{label}</a>
  return (
    <a
      className={s.mail}
      href={'mailto:' + email}
      aria-label={label}
      aria-describedby="support-email"
      onFocus={() => setDismissed(false)}
      onMouseEnter={() => setDismissed(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setDismissed(true)
      }}
    >
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
        <path d="M1 6h2v12h18V6h2v14H1zM3 6h18v2H3z" />
        <path className={s.flap} d="M3 8h3v2H3zm3 2h3v2H6zm3 2h6v2H9zm6-2h3v2h-3zm3-2h3v2h-3z" />
      </svg>
      <span id="support-email" role="tooltip" hidden={dismissed}>
        {email}
      </span>
    </a>
  )
}
