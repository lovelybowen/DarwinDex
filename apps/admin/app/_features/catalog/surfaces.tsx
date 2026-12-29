import { Icon } from '@darwindex/ui/icon'
import { useEffect, useRef, useState } from 'react'
import { CardFace } from '@darwindex/ui/card'
import { RangeLayer } from '@darwindex/ui/range'
import { Tile, Silhouette } from '@darwindex/ui/tile'
import grid from '@darwindex/ui/tile.module.css'
import shell from '@darwindex/ui/handheld.module.css'
import { drawPoster, type Poster } from '@darwindex/ui/poster'
import type { AssetProps } from './artwork'
import css from './preview.module.css'

// The poster normally uses an opaque player illustration. Give the transparent
// placeholder the same light backing as the card without changing the asset.
async function posterPlaceholder(source: string) {
  const image = new Image()
  image.src = source
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')!
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--body-copy').trim()
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0)
  return canvas.toDataURL()
}

function missingGlyph(values: string[], english: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return true
  ctx.font = english ? '32px VT323, FieldPixel, sans-serif' : '32px FieldPixel, sans-serif'
  function glyph(char: string) {
    ctx!.clearRect(0, 0, 48, 48)
    ctx!.fillText(char, 0, 36)
    return ctx!.getImageData(0, 0, 48, 48).data
  }
  const missing = glyph(String.fromCodePoint(0x10ffff))
  return [...new Set(values.join(''))].some(
    (char) => !/[\s\x20-\x7e]/u.test(char) && glyph(char).every((v, i) => v === missing[i]),
  )
}

export type Surface = 'card' | 'dex' | 'share'
export function SurfaceView({
  surface,
  language,
  record,
  editing,
  seen,
  t,
}: Pick<AssetProps, 'record' | 'editing' | 't'> & {
  surface: Surface
  language: 'zh' | 'en'
  seen: () => void
}) {
  const { content } = editing.draft!
  const { selected, distribution } = editing.assets!
  const { rarity, stats } = content
  const english = language === 'en'
  const silhouette = selected?.silhouette && 'data:image/png;base64,' + selected.silhouette
  const geo = distribution?.geojson && JSON.parse(distribution.geojson)
  const unavailable = surface === 'card' && distribution && !geo
  const data: Poster | undefined =
    silhouette && rarity && stats.every((v) => v !== null)
      ? {
          art: silhouette,
          english,
          tier: rarity,
          stats,
          name: content.name[language],
          scientificName: record.scientificName,
          traits: content.trait[language],
          fact: content.facts[0]?.[language] ?? '',
          nickname: 'Sam',
          by: english ? 'Found by' : '发现者',
          date: new Date('2026-12-14').toLocaleDateString(english ? 'en-US' : 'zh-CN', {
            timeZone: 'UTC',
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          }),
        }
      : undefined
  const [unreadable, setUnreadable] = useState(false)
  const [failed, setFailed] = useState(false)
  const poster = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let active = true
    async function render() {
      if (!data || !silhouette || unavailable) return
      if (surface === 'share') {
        const art = await posterPlaceholder(silhouette)
        if (!active) return
        const canvas = await drawPoster({ ...data, art })
        if (active) poster.current?.replaceChildren(canvas)
      } else {
        await Promise.all(Array.from(view.current!.querySelectorAll('img'), (image) => image.decode()))
        await document.fonts.ready
        if (
          active &&
          surface === 'card' &&
          missingGlyph(
            [
              content.name,
              content.trait,
              content.introduction,
              ...content.clues,
              ...content.facts,
              ...(geo ? [geo.properties.source, geo.properties.precision] : []),
            ].map((field) => field[language]),
            english,
          )
        ) {
          setUnreadable(true)
          return
        }
      }
      if (active) seen()
    }
    render().catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
    }
  }, [])
  if (!data || !silhouette)
    return <p>{t('Select artwork, tier and all six scores.', '请选择素材、档位并填写六项属性。')}</p>
  if (unavailable)
    return (
      <p role="alert">
        {t(
          'Map unavailable. Reopen the draft or hide the map.',
          '分布地图无法读取，请重新打开草稿或隐藏地图。',
        )}
      </p>
    )
  if (failed)
    return (
      <p role="alert">
        {t('Preview failed. Reopen this tab to retry.', '预览失败，请重新打开此项重试。')}
      </p>
    )
  if (surface === 'share')
    return <div className={css.poster} ref={poster} aria-label={t('Share PNG', '分享图')} />
  const dex = surface === 'dex'
  const tr = (en: string, zh: string) => (english ? en : zh)
  return (
    <div className={css.screen} data-surface={surface} ref={view}>
      {unreadable && (
        <p role="alert">{t('Missing glyph. Fix the text before approval.', '请修正缺字后再审核。')}</p>
      )}
      <div className={css.device}>
        <div className={shell.shell} lang={language} data-preview>
          <div className={shell.header}>
            <span className={shell.lamp} data-blocked="false" />
            <b>{dex ? tr('MY DEX', '我的图鉴') : tr('MY CARD', '我的卡片')}</b>
            <span className={shell.lamp} />
          </div>
          <div className={shell.content} tabIndex={0}>
            {dex ? (
              <div className={css.dex}>
                <div className={css.tools}>
                  <span>{tr('All species', '全部物种')}</span>
                  <span>{tr('Recent', '最新')}</span>
                </div>
                <div className={grid.grid}>
                  <article>
                    <div className={grid.tile}>
                      <Tile
                        cover={<img src={silhouette} alt={data.name} />}
                        tier={data.tier}
                        english={english}
                        copies="×1"
                        name={data.name}
                        unread
                      />
                    </div>
                  </article>
                  <article>
                    <div className={grid.tile}>
                      <Tile
                        cover={<img src={silhouette} alt={tr('Silhouette', '剪影')} />}
                        tier={data.tier}
                        english={english}
                      />
                    </div>
                  </article>
                  {(
                    [
                      'butterfly',
                      'bird',
                      'quadruped',
                      'turtle',
                      'animal',
                      'spider',
                      'frog',
                      'fish',
                      'bird',
                      'animal',
                    ] as const
                  ).map((shape, i) => (
                    <article key={i}>
                      <div className={grid.tile}>
                        <Tile
                          cover={<Silhouette shape={shape} />}
                          tier={i % 3 === 0 ? 'uncommon' : i === 6 ? 'rare' : 'common'}
                          english={english}
                        />
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <CardFace
                guide={
                  <>
                    　<u>{tr('Ask Dr. Lin', '请林博士讲解')}</u>
                  </>
                }
                data={data}
                introduction={content.introduction[language]}
              >
                {geo && (
                  <>
                    <RangeLayer range={geo} />
                    <small>
                      {geo.properties.source[language]} · {geo.properties.precision[language]}
                    </small>
                  </>
                )}
              </CardFace>
            )}
          </div>
          <div className={shell.footer} data-secondary="true" inert>
            <div className={css.panel}>
              <button data-key="side" aria-current={dex ? 'page' : undefined}>
                <Icon name="paw" /> {tr('DEX', '图鉴')}
              </button>
              <span>
                <b>{dex ? tr('SPECIES', '物种') : data.name}</b>
                {dex ? '1/12' : '1/1'}
              </span>
              <button data-key="side">
                <Icon name={dex ? 'profile' : 'share'} />
                {dex ? tr('PROFILE', '我的') : tr('SHARE', '分享')}
              </button>
            </div>
            <button data-key="main">
              <Icon name="camera" />
              {dex ? tr('SCAN', '扫描') : tr('SCAN AGAIN', '再次扫描')}
            </button>
            <span className={shell.vents} />
          </div>
        </div>
      </div>
    </div>
  )
}
