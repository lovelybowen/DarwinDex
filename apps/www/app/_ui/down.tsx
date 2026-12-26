import s from './down.module.css'

export function Down({ to, label }: { to: string; label: string }) {
  return (
    <a className={s.down} href={`#${to}`} aria-label={label}>
      <svg aria-hidden="true" width="28" height="24" viewBox="0 0 28 24" fill="currentColor">
        <path d="M0 0h6v3h5v3h6V3h5V0h6v4h-5v3h-5v3h-8V7H5V4H0z" />
        <path transform="translate(0 11)" d="M0 0h6v3h5v3h6V3h5V0h6v4h-5v3h-5v3h-8V7H5V4H0z" />
      </svg>
    </a>
  )
}
