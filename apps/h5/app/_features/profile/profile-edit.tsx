import { InlineError } from '../../_ui/inline-error'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../../_ui/icon'
import { catSrc } from '../../_ui/animal-art'
import { ProfileImage, Paging } from './profile-cards'
import { useProfile, type Identity, type ProfileData } from '../profile-data'
import { useProfileEdit, type Change } from './profile-client'
import { Dialog, DialogHeading } from '../../_ui/dialog'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './profile.module.css'

type Base = Identity & { english: boolean; back: () => void }
export type ProfileDraft = { kind: 'name'; value: string } | { kind: 'avatar'; value: Selection }
type Edit = Base & {
  draft?: ProfileDraft
  remember: (draft: ProfileDraft) => void
  profile: ProfileData
  saved: (value: ProfileData) => void
}
type Selection = Extract<Change, { avatar: unknown }>['avatar']

export function Nickname(props: Edit & { email: string; joined: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => input.current?.focus({ preventScroll: true }), [])
  const { profile, english, back, saved } = props
  const [value, setValue] = useState(props.draft?.kind === 'name' ? props.draft.value : profile.nickname)
  const { busy, failed, save } = useProfileEdit(props, saved)
  const tr = (zh: string, en: string) => (english ? en : zh)
  return (
    <Dialog
      className={s.dialog + ' ' + s.rename}
      aria-labelledby="rename-title"
      busy={busy}
      onDismiss={back}
    >
      <DialogHeading id="rename-title" english={english} close={back} busy={busy}>
        {tr('编辑档案', 'Edit profile')}
      </DialogHeading>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) void save({ nickname: value.trim() })
        }}
      >
        <label htmlFor="nickname">{tr('昵称', 'Nickname')}</label>
        <input
          id="nickname"
          ref={input}
          autoComplete="nickname"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            props.remember({ kind: 'name', value: e.target.value })
          }}
          disabled={busy}
        />
        <dl className={s.accountInfo}>
          <dt>{tr('邮箱', 'Email')}</dt>
          <dd>
            <bdi>{props.email}</bdi>
          </dd>
          <dt>{tr('加入日期', 'Joined')}</dt>
          <dd>{props.joined ?? '—'}</dd>
        </dl>
        {failed && (
          <InlineError>{tr('未能保存昵称，请重试。', 'Could not save your name. Retry.')}</InlineError>
        )}
        {!value.trim() && <p role="status">{tr('请输入昵称后保存。', 'Enter a nickname to save.')}</p>}
        <button type="submit" className={s.save} disabled={busy || !value.trim()}>
          {busy ? tr('正在保存…', 'SAVING…') : tr('保存昵称', 'SAVE NAME')}
        </button>
      </form>
    </Dialog>
  )
}

const official = {
  fox: ['像素狐狸', 'Pixel fox'],
  rabbit: ['像素兔子', 'Pixel rabbit'],
  cat: ['像素家猫', 'Pixel cat'],
} as const

function Fox({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 20 18" width="80" shapeRendering="crispEdges">
      <path fill="var(--edge)" d="M1 0h3v2h2v2h8V2h2V0h3v9h1v4h-3v2h-4v2H7v-2H3v-2H0V9h1z" />
      <path fill="var(--brand-orange)" d="M2 2h2v2h2v1h8V4h2V2h2v8h1v2h-4v2H5v-2H1v-2h1z" />
      <path fill="var(--speech)" d="M1 10h4v2h3v-1h4v1h3v-2h4v2h-3v2h-4v2H8v-2H4v-2H1z" />
      <path fill="var(--edge)" d="M5 8h2v3H5zM13 8h2v3h-2zM9 12h2v2H9z" />
    </svg>
  )
}

function Animal({ animal, english }: { animal: keyof typeof official; english: boolean }) {
  const label = official[animal][english ? 1 : 0]
  if (animal === 'fox') return <Fox label={label} />
  return <img src={animal === 'rabbit' ? '/rabbit.svg' : catSrc} alt={label} />
}

export function Avatar(props: Identity & { english: boolean; avatar: ProfileData['avatar'] }) {
  const { avatar, english } = props
  if ('official' in avatar) return <Animal animal={avatar.official} english={english} />
  return <ProfileImage {...props} version={avatar.version} alt={english ? 'Your avatar' : '当前头像'} />
}

export function AvatarPicker(props: Edit) {
  const { profile, english, back, saved } = props
  const tr = (zh: string, en: string) => (english ? en : zh)
  const list = useProfile(props, { section: 'cards' })
  const [draft, setDraft] = useState<Selection | undefined>(
    props.draft?.kind === 'avatar' ? props.draft.value : undefined,
  )
  function select(value: Selection) {
    setDraft(value)
    props.remember({ kind: 'avatar', value })
  }
  const selectedCard =
    draft && 'cardId' in draft ? list.data?.cards.find((card) => card.id === draft.cardId) : undefined
  const selection = draft && ('official' in draft || selectedCard) ? draft : undefined
  const { busy, failed, save } = useProfileEdit(props, saved)
  const current = selection ?? profile.avatar
  const unchanged =
    'official' in current
      ? 'official' in profile.avatar && current.official === profile.avatar.official
      : 'cardId' in profile.avatar && current.cardId === profile.avatar.cardId
  const label =
    'official' in current
      ? official[current.official][english ? 1 : 0]
      : (list.data?.cards.find((card) => card.id === current.cardId)?.commonName[
          english ? 'en' : 'zh'
        ] ?? tr('当前头像', 'Current avatar'))
  return (
    <Dialog
      className={s.dialog + ' ' + s.avatarDialog}
      aria-labelledby="avatar-title"
      busy={busy}
      onDismiss={back}
    >
      <DialogHeading id="avatar-title" english={english} close={back} busy={busy}>
        {tr('更换头像', 'Choose avatar')}
      </DialogHeading>
      <div className={s.preview} aria-live="polite">
        <div aria-hidden="true">
          {unchanged ? (
            <Avatar {...props} avatar={profile.avatar} />
          ) : 'official' in current ? (
            <Animal animal={current.official} english={english} />
          ) : (
            selectedCard && <ProfileImage {...props} cardId={selectedCard.id} />
          )}
        </div>
        <strong>{label}</strong>
      </div>
      <section className={s.picker}>
        <h3>{tr('官方头像', 'Official avatars')}</h3>
        <div className={s.choices}>
          {(Object.keys(official) as (keyof typeof official)[]).map((animal) => (
            <button
              key={animal}
              disabled={busy}
              type="button"
              aria-pressed={'official' in current && animal === current.official}
              onClick={() => select({ official: animal })}
            >
              <Animal animal={animal} english={english} />
              {'official' in current && animal === current.official && (
                <span>
                  <Icon name="check" />
                </span>
              )}
            </button>
          ))}
        </div>
        <h3>{tr('我的图鉴', 'My Dex')}</h3>
        {list.data?.total === 0 && (
          <ReadFeedback state="empty">
            {tr('收藏卡片后，可以在这里选择插画。', 'Save a card to choose its illustration here.')}
          </ReadFeedback>
        )}
        <div className={s.choices}>
          {list.data?.cards.map((card, index) => {
            const label =
              card.commonName[english ? 'en' : 'zh'] + ' · ' + card.collectedOn + ' · ' + (index + 1)
            return (
              <button
                type="button"
                key={card.id}
                aria-label={label}
                aria-pressed={'cardId' in current && current.cardId === card.id}
                disabled={busy}
                onClick={() => select({ cardId: card.id })}
              >
                <ProfileImage {...props} cardId={card.id} />
                {'cardId' in current && current.cardId === card.id && (
                  <span>
                    <Icon name="check" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <Paging list={list} english={english} />
      </section>
      <div className={s.avatarActions}>
        {failed && (
          <div className={s.saveError}>
            <InlineError>{tr('未能保存头像，请重试。', 'Avatar not saved. Retry.')}</InlineError>
          </div>
        )}
        <button
          type="button"
          className={s.save}
          disabled={busy || !selection || unchanged}
          onClick={() => selection && void save({ avatar: selection })}
        >
          {busy ? tr('正在保存…', 'SAVING…') : tr('保存头像', 'SAVE AVATAR')}
        </button>
      </div>
    </Dialog>
  )
}
