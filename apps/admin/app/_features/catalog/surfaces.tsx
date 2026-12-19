import { useEffect, useRef, useState } from 'react'
import { CardFace } from '@darwindex/ui/card'
import { RangeLayer } from '@darwindex/ui/range'
import { Tile, Silhouette } from '@darwindex/ui/tile'
import grid from '@darwindex/ui/tile.module.css'
import shell from '@darwindex/ui/handheld.module.css'
import { drawPoster, type Poster } from '@darwindex/ui/poster'
import type { AssetProps } from './artwork'
import css from './preview.module.css'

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
  const art = selected?.illustration && 'data:image/png;base64,' + selected.illustration
  const silhouette = selected?.silhouette && 'data:image/png;base64,' + selected.silhouette
  const geo = distribution?.geojson && JSON.parse(distribution.geojson)
  const data: Poster | undefined =
    art && rarity && stats.every((v) => v !== null)
      ? {
          art,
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
  const [failed, setFailed] = useState(false)
  const poster = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let active = true
    async function render() {
      if (!data || !silhouette) return
      if (surface === 'share') {
        const canvas = await drawPoster(data)
        if (active) poster.current?.replaceChildren(canvas)
      } else {
        await Promise.all(Array.from(view.current!.querySelectorAll('img'), (image) => image.decode()))
        await document.fonts.ready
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
    <div className={css.screen} ref={view}>
      <div className={shell.shell} lang={language}>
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
                      cover={<img src={art} alt={data.name} />}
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
              guide={tr('　Ask Dr. Lin', '　请林博士讲解')}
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
            <button data-key="side">{tr('DEX', '图鉴')}</button>
            <span>
              {dex ? tr('SPECIES', '物种') : data.name}
              <br />
              {dex ? '1/12' : '1/1'}
            </span>
            <button data-key="side">{dex ? tr('PROFILE', '我的') : tr('SHARE', '分享')}</button>
          </div>
          <button data-key="main">{dex ? tr('SCAN', '扫描') : tr('SCAN AGAIN', '再次扫描')}</button>
          <span className={shell.vents} />
        </div>
      </div>
      <small>{t('Player view · Sample data', '玩家视图 · 示例资料')}</small>
    </div>
  )
}
