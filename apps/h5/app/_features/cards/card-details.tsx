import { Icon } from '../../_ui/icon'
import { CardFace, CardIcon } from '@darwindex/ui/card'
export { CardIcon }
import { PosterDialog, type PosterAction } from './poster-dialog'
import { SpeciesMap } from './species-map'
import { useEffect, useRef, useState } from 'react'
import type { components } from '@darwindex/contracts/player'
import { useProfile } from '../profile-data'
import { playerApi as api } from '../auth'
import { Guide, type GuideData } from './guide'
import { Handheld } from '../../_ui/handheld'
import { ControlPanel, StatusDisplay } from '../../_ui/navigation'
import s from './card-details.module.css'

type Card = components['schemas']['PendingCard']
export type PendingSlot = { id: string; instanceId: string }
type PhotoAccess = { playerId: string; signIn: () => void; pending?: PendingSlot }

export function CardContent({
  card,
  english,
  identification,
  art,
  playerId,
  signIn,
  pending,
  copies,
  onIllustrated,
  poster,
}: {
  card: Card | components['schemas']['DexCard']
  english: boolean
  identification: GuideData['identification']
  art: string | undefined
  copies?: number
  onIllustrated?: () => void
  poster?: PosterAction
} & PhotoAccess) {
  const { data: credit } = useProfile({ playerId, signIn }, { initial: false })
  const lang = english ? 'en' : 'zh'
  const tr = (zh: string, en: string) => (english ? en : zh)
  const name = identification.commonName[lang]
  const traits = identification.traits.map((label) => label[lang]).join(tr('、', ', '))
  const date = new Date(card.foundOn).toLocaleDateString(english ? 'en-US' : 'zh-CN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  const by = tr('发现者', 'Found by')
  const nickname = credit?.nickname ?? card.nickname
  const count = copies
    ? tr(
        '已收藏 ' + copies + '\u00a0次',
        copies === 1 ? 'Collected once' : 'Collected ' + copies + ' times',
      )
    : ''
  const face = {
    english,
    by,
    name,
    scientificName: identification.scientificName,
    tier: card.rarity,
    stats: card.stats,
    traits,
    fact: card.fact[lang],
    nickname,
    date,
  }
  const dialog = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<'art' | 'photo' | 'guide' | null>(null)
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal()
  }, [panel])
  const close = () => dialog.current?.close()
  const original = panel === 'photo'
  const picture = tr('像素插画', 'PIXEL ART')
  const source = tr('原照', 'ORIGINAL')
  return (
    <>
      <CardFace
        data={{ ...face, art }}
        introduction={card.introduction[lang]}
        guide={
          <>
            　<u>{tr('请林博士讲解', 'Ask Dr. Lin')}</u>
          </>
        }
        count={count}
        collectedInPlace={pending && !!copies}
        onOpen={setPanel}
        onIllustrated={onIllustrated}
      >
        {(card.range || card.discovery) && (
          <SpeciesMap
            key={card.id}
            english={english}
            art={art}
            name={name}
            scientificName={identification.scientificName}
            range={card.range}
            discovery={card.discovery}
            date={date}
            credit={[by + ' ' + nickname, date, count].filter(Boolean).join(' · ')}
          />
        )}
      </CardFace>
      {poster && art && (
        <PosterDialog
          key={poster.mode === 'preview' ? nickname : card.id}
          action={poster}
          data={{ ...face, art }}
        />
      )}
      <dialog
        className={panel === 'guide' ? s.modal : s.viewer}
        ref={dialog}
        onClose={() => setPanel(null)}
        aria-label={panel === 'guide' ? tr('林博士', 'Dr. Lin') : original ? source : picture}
      >
        {panel === 'guide' ? (
          <>
            <img className={s.thumbnail} src={art} alt={name} />
            <Guide
              introduction={false}
              english={english}
              guide={{ id: card.id, closed: false, identification }}
              toggle={close}
            />
          </>
        ) : (
          panel && (
            <Handheld
              english={english}
              title={original ? source : picture}
              secondary={
                <ControlPanel>
                  <button data-key="side" aria-pressed={!original} onClick={() => setPanel('art')}>
                    <CardIcon kind="art" />
                    {picture}
                  </button>
                  <StatusDisplay>
                    {tr('查看', 'VIEW')}
                    <strong>{original ? '2/2' : '1/2'}</strong>
                  </StatusDisplay>
                  <button data-key="side" aria-pressed={original} onClick={() => setPanel('photo')}>
                    <CardIcon kind="camera" />
                    {source}
                  </button>
                </ControlPanel>
              }
              primary={
                <button data-key="neutral" onClick={close}>
                  <Icon name="back" />
                  {tr('返回卡片', 'BACK TO CARD')}
                </button>
              }
            >
              <div className={s.slide}>
                <div>
                  <b>{name}</b>
                  <span>{date}</span>
                </div>
                {original ? (
                  <Original
                    playerId={playerId}
                    pending={pending}
                    cardId={card.id}
                    name={name}
                    signIn={signIn}
                    english={english}
                  />
                ) : (
                  <img src={art} alt={name} />
                )}
                <p>{traits}</p>
              </div>
            </Handheld>
          )
        )}
      </dialog>
    </>
  )
}

// Mount only inside the original-photo slide. Every revisit must recheck
// access, including when switching directly from a previously viewed image.
function Original({
  playerId,
  cardId,
  pending,
  name,
  signIn,
  english,
}: PhotoAccess & { english: boolean; cardId: string; name: string }) {
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [revision, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    let timer: number | undefined
    function release() {
      controller.abort()
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
    function unavailable() {
      release()
      setSrc(undefined)
      setFailed(true)
    }
    async function read(verify?: '1') {
      const header = { 'x-player-id': playerId }
      const options = {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(verify ? 5000 : 20000)]),
        parseAs: 'blob' as const,
      }
      const active =
        pending &&
        (await api.GET('/v1/player/observations/{id}/photo', {
          ...options,
          params: {
            header,
            path: { id: pending.id },
            query: { instanceId: pending.instanceId, verify },
          },
        }))
      // Only the same card can replace a released pending observation.
      const result =
        active && active.error?.code !== 'not_found'
          ? active
          : await api.GET('/v1/player/cards/{id}/original', {
              ...options,
              params: { header, path: { id: cardId }, query: { verify } },
            })
      if (controller.signal.aborted) return
      if (result.error?.code === 'forbidden' || result.error?.code === 'unauthorized') {
        release()
        setSrc(undefined)
        return signIn()
      }
      if (!result.response.ok) return unavailable()
      if (!verify) {
        if (!result.data) return unavailable()
        url = URL.createObjectURL(result.data)
        const image = new Image()
        image.src = url
        await image.decode()
        if (controller.signal.aborted) return
        setSrc(url)
      }
      // A foreground tab can outlive a card or session. Keep the image only
      // while checks succeed. The permission check returns no image bytes.
      if (pending) timer = window.setTimeout(() => void check('1'), 10000)
    }
    async function check(verify?: '1') {
      try {
        await read(verify)
      } catch {
        if (!controller.signal.aborted) unavailable()
      }
    }
    void check()
    window.addEventListener('offline', unavailable)
    return () => {
      window.removeEventListener('offline', unavailable)
      release()
    }
  }, [playerId, cardId, revision, signIn, pending])
  if (src) return <img src={src} alt={name} />
  if (failed)
    return (
      <button
        type="button"
        className={s.retryPhoto}
        onClick={() => {
          setFailed(false)
          retry((n) => n + 1)
        }}
      >
        {english ? 'Original unavailable. Retry' : '无法读取原照，点此重试'}
      </button>
    )
  return <p role="status">{english ? 'Loading original…' : '正在读取原照…'}</p>
}
