import type { ReactNode } from 'react'
import { Icon } from './icon'
import s from './navigation.module.css'

export function ControlPanel({ children }: { children: ReactNode }) {
  return <nav className={s.nav}>{children}</nav>
}

export function StatusDisplay({
  children,
  className,
  large,
  live,
}: {
  children: ReactNode
  className?: string
  large?: boolean
  live?: boolean
}) {
  return (
    <div
      className={className ? s.display + ' ' + className : s.display}
      role={live ? 'status' : undefined}
      data-large={large}
    >
      {children}
    </div>
  )
}

export function MetricDisplay({
  label,
  pending,
  children,
}: {
  label: string
  pending: boolean
  children: ReactNode
}) {
  return (
    <StatusDisplay className={s.metric}>
      <div key={pending ? 'waiting' : 'ready'} aria-busy={pending}>
        <span>{label}</span>
        <strong>{pending ? '…' : children}</strong>
      </div>
    </StatusDisplay>
  )
}

type Navigation = {
  english: boolean
  unread?: boolean
  dex: () => void
  children: ReactNode
}

function DexKey({
  english,
  unread,
  dex,
  current,
  busy,
}: Omit<Navigation, 'children'> & {
  current?: boolean
  busy?: boolean
}) {
  return (
    <button
      type="button"
      data-key="side"
      onClick={dex}
      disabled={busy}
      className={unread ? s.unread : undefined}
      aria-current={current ? 'page' : undefined}
      aria-description={unread ? (english ? 'New collection' : '有新收藏') : undefined}
    >
      <Icon name="paw" />
      {english ? 'DEX' : '图鉴'}
    </button>
  )
}

export function PlayerNavigation({
  english,
  unread,
  dex,
  profile,
  current,
  busy,
  children,
}: Navigation & {
  profile: () => void
  current?: 'dex' | 'profile'
  busy?: boolean
}) {
  return (
    <ControlPanel>
      <DexKey english={english} unread={unread} dex={dex} current={current === 'dex'} busy={busy} />
      {children}
      <button
        type="button"
        data-key="side"
        onClick={profile}
        disabled={busy}
        aria-current={current === 'profile' ? 'page' : undefined}
      >
        <Icon name="profile" />
        {english ? 'PROFILE' : '个人资料'}
      </button>
    </ControlPanel>
  )
}

export function CardNavigation({
  english,
  unread,
  dex,
  children,
  share,
  shareDescriptionId,
}: Navigation & { share?: () => void; shareDescriptionId?: string }) {
  return (
    <ControlPanel>
      <DexKey english={english} unread={unread} dex={dex} />
      {children}
      <button
        type="button"
        data-key="side"
        onClick={share}
        disabled={!share}
        aria-describedby={shareDescriptionId}
      >
        <Icon name="share" />
        {english ? 'SHARE' : '分享'}
      </button>
    </ControlPanel>
  )
}

export function ScanKey({
  english,
  scan,
  busy,
  again,
}: {
  english: boolean
  scan: () => void
  busy?: boolean
  again?: boolean
}) {
  return (
    <button data-key="main" type="button" disabled={busy} onClick={scan}>
      <Icon name="camera" />
      {again ? (english ? 'SCAN AGAIN' : '再次扫描') : english ? 'SCAN' : '扫描'}
    </button>
  )
}
