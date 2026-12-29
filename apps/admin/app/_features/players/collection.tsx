import { NoResults } from '../../_ui/read-state'
import { Badge } from '../../_ui/base/badge'
import { ArrowLeft, Library, History, ExternalLink } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { NativeSelect } from '../../_ui/base/native-select'
import { rarityOptions } from '@darwindex/ui/rarity'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { PageTitle } from '../../_ui/page-title'
import { Timeline, outcome, userTime } from './timeline'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import css from './players.module.css'

type Dex = components['schemas']['AdminDex']
type Translate = WorkspaceProps['t']
type Props = { inspect: (id: string) => void; t: Translate; data: Dex; paging: React.ReactNode }
function Art({ id, t, thumbnail }: { id: string; t: Translate; thumbnail?: boolean }) {
  const [failed, fail] = useState(false)
  return failed ? (
    <span>{thumbnail ? '-' : t('Illustration unavailable.', '插画不可用。')}</span>
  ) : (
    <img
      width="128"
      height="128"
      alt={thumbnail ? '' : t('Individual illustration', '个体插画')}
      crossOrigin="use-credentials"
      onError={() => fail(true)}
      src={process.env.NEXT_PUBLIC_API_URL + '/v1/admin/cards/' + id + '/illustration'}
    />
  )
}
export function Collection({
  inspect,
  selectedScan,
  t,
  data,
  paging,
  english,
  species,
  filter,
  back,
}: Props & {
  selectedScan?: string
  english: boolean
  species: string
  filter: (id: string) => void
  back: () => void
}) {
  const [picked, pick] = useState(
    data.items.find((item) => item.scanId === selectedScan) ?? data.items[0],
  )
  const [source, open] = useState(false)
  const tier = rarityOptions(english)
  return (
    <>
      <div className={css.profileHeader}>
        <Button
          variant="outline"
          size="icon"
          title={t('Back to user', '返回玩家')}
          aria-label={t('Back to user', '返回玩家')}
          onClick={back}
        >
          <ArrowLeft />
        </Button>
        <div className="flex-1 min-w-0">
          <PageTitle title={data.nickname + t("'s collection", '的图鉴')} />
          <b>{data.nickname}</b>
          <small title={data.id}>
            {data.id.slice(0, 8)} · {data.species.length}
            {t(' species', ' 种')} · {data.cards}
            {t(data.cards === 1 ? ' card' : ' cards', ' 张卡')}
          </small>
        </div>
        <Badge variant="secondary">{t('Read only', '只读')}</Badge>
      </div>
      <div className={css.split + ' ' + css.dex}>
        <section className={css.cardList}>
          <div className="row">
            <h2 className={css.label}>
              <Library />
              {t('Current cards', '有效卡片')}
            </h2>
            {(data.species.length > 1 || species) && (
              <NativeSelect
                aria-label={t('Species', '物种')}
                value={species}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t('All species', '全部物种')}</option>
                {data.species.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(s.name.en, s.name.zh)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </div>
          <div className={css.choices}>
            {data.items.map((item) => (
              <button
                key={item.cardId}
                aria-label={item.cardId.slice(0, 8)}
                aria-pressed={item.cardId === picked?.cardId}
                title={item.cardId}
                onClick={() => pick(item)}
              >
                <Art id={item.cardId} t={t} thumbnail />
                <span>
                  <span className="flex flex-wrap items-center justify-between gap-1">
                    <b>{t(item.name.en, item.name.zh)}</b>
                    <Badge variant="secondary">{outcome(t, item.outcome)}</Badge>
                  </span>
                  <small>
                    {item.cardId.slice(0, 8)} · {userTime(item.savedAt)} UTC
                  </small>
                </span>
              </button>
            ))}
            {!picked && <NoResults>{t('No cards found.', '没有有效卡片。')}</NoResults>}
          </div>
          {paging}
        </section>
        {picked && (
          <section className={css.cardDetail}>
            <div className={css.preview}>
              <Art key={picked.cardId} id={picked.cardId} t={t} />
              <div>
                <h2>{t(picked.name.en, picked.name.zh)}</h2>
                <Badge variant="secondary">{tier[picked.rarity]}</Badge>
                <dl>
                  <dt>{t('Card ID', '卡片编号')}</dt>
                  <dd>{picked.cardId}</dd>
                  <dt>{t('Method', '入鉴方式')}</dt>
                  <dd>{outcome(t, picked.outcome)}</dd>
                </dl>
              </div>
            </div>
            <div className={css.events}>
              <div className="row">
                <h2 className={css.label}>
                  <History />
                  {t('Timeline · UTC', '时间线 · UTC')}
                </h2>
                <div>
                  {t('Source scan', '关联扫描')} ·{' '}
                  <Button size="sm" variant="outline" title={picked.scanId} onClick={() => open(true)}>
                    {picked.scanId.slice(0, 8)}
                    <ExternalLink />
                  </Button>
                </div>
              </div>
              <ol>
                {(
                  [
                    [t('Received', '已接收'), picked.receivedAt],
                    [t('Card ready', '成卡'), picked.readyAt],
                    [t('Saved', '入鉴'), picked.savedAt],
                  ] as const
                ).map(([label, at]) => (
                  <li key={label}>
                    {label}
                    <small>{userTime(at, true)}</small>
                  </li>
                ))}
              </ol>
            </div>
            {source && (
              <div>
                <Timeline inspect={inspect} item={picked} t={t} close={() => open(false)} />
              </div>
            )}
          </section>
        )}
      </div>
    </>
  )
}
