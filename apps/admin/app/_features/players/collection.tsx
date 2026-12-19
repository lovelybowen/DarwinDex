import { rarityOptions } from '@darwindex/ui/rarity'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { stamp } from '../../_lib/stamp'
import { Timeline, outcome } from './timeline'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'

type Dex = components['schemas']['AdminDex']
type Translate = WorkspaceProps['t']
type Props = { inspect: (id: string) => void; t: Translate; data: Dex; paging: React.ReactNode }
function Art({ id, t }: { id: string; t: Translate }) {
  const [failed, fail] = useState(false)
  return failed ? (
    <p>{t('Illustration unavailable.', '插画不可用。')}</p>
  ) : (
    <img
      width="110"
      height="110"
      alt={t('Individual illustration', '个体插画')}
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
      <div className="row">
        <div>
          <h1>
            {data.nickname}
            {t("'s collection", '的图鉴')}
          </h1>
          <span title={data.id}>{data.id.slice(0, 8)}</span> · {data.species.length}
          {t(' species', ' 种')} · {data.cards}
          {t(' cards', ' 张卡')} · {t('Read only', '只读')}
        </div>
        <button className={ui.secondary} onClick={back}>
          {t('Back to user', '返回玩家')}
        </button>
      </div>
      <div className={css.split}>
        <div className={ui.stack}>
          <section>
            <div className="row">
              <h2>{t('Current cards', '有效卡片')}</h2>
              {(data.species.length > 1 || species) && (
                <select
                  className={ui.secondary}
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
                </select>
              )}
            </div>
            <div className={css.scroll}>
              <table className={css.cards}>
                <thead>
                  <tr>
                    <th>{t('Species', '物种')}</th>
                    <th>{t('Card', '卡片')}</th>
                    <th>{t('Saved · UTC', '入鉴 · UTC')}</th>
                    <th>{t('Method', '方式')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.cardId} className={picked?.cardId === item.cardId ? css.selected : ''}>
                      <td>{t(item.name.en, item.name.zh)}</td>
                      <td>
                        <button
                          aria-pressed={item.cardId === picked?.cardId}
                          title={item.cardId}
                          onClick={() => pick(item)}
                        >
                          {item.cardId.slice(0, 8)}
                        </button>
                      </td>
                      <td>{stamp(item.savedAt)}</td>
                      <td>{outcome(t, item.outcome)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!picked && <p>{t('No cards found.', '没有有效卡片。')}</p>}
            {paging}
          </section>
          <div className="note">
            {t(
              'Select a card ID to inspect the collection record. Discovery locations are private.',
              '选择卡片编号查看收藏记录。发现地点仅玩家可见。',
            )}
          </div>
        </div>
        {picked && (
          <div className={ui.stack}>
            <section>
              <h2>{t('Card details', '卡片详情')}</h2>
              <div>
                <Art key={picked.cardId} id={picked.cardId} t={t} />
                <h2>{t(picked.name.en, picked.name.zh)}</h2>
                <div className={ui.lines}>
                  <div>
                    {t('Card', '卡片')}
                    <b title={picked.cardId}>{picked.cardId.slice(0, 8)}</b>
                  </div>
                  <div>
                    {t('Source scan', '关联扫描')}
                    <b>
                      <button title={picked.scanId} onClick={() => open(true)}>
                        {picked.scanId.slice(0, 8)}
                      </button>
                    </b>
                  </div>
                  <div>
                    {t('Saved · UTC', '入鉴 · UTC')}
                    <b>{stamp(picked.savedAt)}</b>
                  </div>
                  <div>
                    {t('Method', '方式')}
                    <b>{outcome(t, picked.outcome)}</b>
                  </div>
                  <div>
                    {t('Acquisition tier', '取得档')}
                    <b>{tier[picked.rarity]}</b>
                  </div>
                </div>
              </div>
            </section>
            <div className="note">
              {t(
                'Original photos are available only through the audited scan view.',
                '原照仅限在有审计记录的扫描详情中查看。',
              )}
            </div>
            {source && (
              <div className={css.source}>
                <Timeline inspect={inspect} item={picked} t={t} close={() => open(false)} />
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
