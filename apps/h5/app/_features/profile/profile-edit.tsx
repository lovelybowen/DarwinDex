import { useState } from 'react'
import { Handheld } from '../../_ui/handheld'
import { catSrc } from '../../_ui/animal-art'
import { ProfileImage, Paging } from './profile-cards'
import { useProfile, type Identity, type ProfileData } from '../profile-data'
import { useProfileEdit, type Change } from './profile-client'
import { Dialog } from '../../_ui/dialog'
import { ReadFeedback } from '../../_ui/read-feedback'
import s from './profile.module.css'

type Base = Identity & { english: boolean; back: () => void }
type Edit = Base & { profile: ProfileData; saved: (value: ProfileData) => void }
type Selection = Extract<Change, { avatar: unknown }>['avatar']

export function Nickname(props: Edit) {
  const { profile, english, back, saved } = props
  const [value, setValue] = useState(profile.nickname)
  const { busy, failed, save } = useProfileEdit(props, saved)
  const tr = (zh: string, en: string) => (english ? en : zh)
  return (
    <Dialog
      className={s.dialog + ' ' + s.rename}
      aria-labelledby="rename-title"
      busy={busy}
      onDismiss={back}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) void save({ nickname: value.trim() })
        }}
      >
        <h2 id="rename-title">{tr('修改昵称', 'Edit nickname')}</h2>
        <input
          aria-label={tr('昵称', 'Nickname')}
          autoComplete="nickname"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={busy}
        />
        <p>
          {tr(
            '昵称会显示在你的卡片上。已分享的图片不会改变。',
            'Your name appears on your cards. Images you’ve already shared won’t change.',
          )}
        </p>
        {failed && (
          <p role="alert">{tr('未能保存昵称，请重试。', 'Could not save your name. Retry.')}</p>
        )}
        {!value.trim() && <p role="status">{tr('请输入昵称后保存。', 'Enter a nickname to save.')}</p>}
        <button type="submit" className={s.save} disabled={busy || !value.trim()}>
          {busy ? tr('正在保存…', 'SAVING…') : tr('保存昵称', 'SAVE NAME')}
        </button>
        <button type="button" className={s.cancel} onClick={back} disabled={busy}>
          {tr('取消', 'Cancel')}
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
  const [draft, select] = useState<Selection>()
  const selection =
    draft && 'cardId' in draft && !list.data?.cards.some((card) => card.id === draft.cardId)
      ? undefined
      : draft
  const { busy, failed, save } = useProfileEdit(props, saved)
  const current = selection ?? profile.avatar
  return (
    <Handheld
      english={english}
      title={tr('选择头像', 'CHOOSE AVATAR')}
      secondary={
        <>
          {failed ? (
            <span role="alert" className={s.saveError}>
              {tr('未能保存头像，请重试。', 'Avatar not saved. Retry.')}
            </span>
          ) : (
            !selection && (
              <span className={s.selectHint}>
                {tr('先选择一个头像再保存。', 'Choose an avatar to save.')}
              </span>
            )
          )}
          <button type="button" disabled={busy} onClick={back}>
            {tr('取消', 'Cancel')}
          </button>
        </>
      }
      primary={
        <button
          type="button"
          data-key="main"
          onClick={() => selection && void save({ avatar: selection })}
          disabled={busy || !selection}
        >
          {busy ? tr('正在保存…', 'SAVING…') : tr('保存头像', 'SAVE AVATAR')}
        </button>
      }
    >
      <section className={s.picker}>
        <div className={s.panel + ' ' + s.identity}>
          <Avatar {...props} avatar={profile.avatar} />
          <div>
            <h1>{profile.nickname}</h1>
            <span>{tr('当前头像', 'Current avatar')}</span>
          </div>
        </div>
        <h2>{tr('官方头像', 'Official avatars')}</h2>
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
            </button>
          ))}
        </div>
        <h2>{tr('来自我的图鉴', 'From your Dex')}</h2>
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
              </button>
            )
          })}
        </div>
        <Paging list={list} english={english} />
        <p>
          {tr(
            '头像会单独保存。删除原卡片不会移除头像。',
            'We save a separate copy. Deleting the original card won’t remove your avatar.',
          )}
        </p>
      </section>
    </Handheld>
  )
}
