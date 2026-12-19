import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { rarityOptions, type Tier } from '@darwindex/ui/rarity'
import { api } from '../auth'
import { Modal, primary, type Editing } from './editing'
import type { Species, Translate } from './identity'
import css from './catalog.module.css'
import styles from './rarity.module.css'

type Row = components['schemas']['RaritySuggestion']

export function useRarity(editing: Editing, reviewing: boolean) {
  const [rows, setRows] = useState<Row[]>()
  function refresh() {
    editing.request(async (signal) => {
      const result = await api.GET('/v1/admin/rarity-suggestions', { signal })
      if (!result.data) return editing.failed(result.response.status)
      setRows(result.data)
    })
  }
  useEffect(() => {
    setRows(undefined)
    refresh()
  }, [reviewing])
  return { rows, refresh }
}

export function Finders({ t }: { t: Translate }) {
  return (
    <>
      <button className={styles.tip} popoverTarget="finder-rule" aria-describedby="finder-rule">
        {t('Finders', '发现人数')} <span>?</span>
      </button>
      <span role="tooltip" className={styles.rule} id="finder-rule" popover="auto">
        <b>{t('Unique finders', '独立发现人数')}</b>
        {t(
          'Count each account once at its first valid save. Deleting a card and collecting again never adds another finder.',
          '每个账号仅统计首次有效入鉴。删卡重收仍只算一人。',
        )}
      </span>
    </>
  )
}

export function RarityReview({
  t,
  rows,
  editing,
  preview,
  refresh,
}: {
  t: Translate
  rows?: Row[]
  editing: Editing
  preview: (record: Species) => void
  refresh: () => void
}) {
  const [query, search] = useState('')
  const [selected, select] = useState<string>()
  const [offset, move] = useState(0)
  const { busy } = editing
  if (!rows)
    return busy ? null : (
      <button className={css.secondary} onClick={refresh}>
        {t('Retry', '重试')}
      </button>
    )
  const tiers = rarityOptions(t('en', 'zh') === 'en')
  const term = query.trim().toLowerCase()
  const matches = rows.filter(({ record, name }) =>
    [record.scientificName, name.en, name.zh].some((value) => value.toLowerCase().includes(term)),
  )
  const start = offset < matches.length ? offset : 0
  const visible = matches.slice(start, start + 8)
  const active = visible.find((row) => row.record.speciesId === selected) ?? visible[0]
  return (
    <div className={css.split}>
      <section className={css.list}>
        <form onSubmit={(e) => e.preventDefault()}>
          <input
            aria-label={t('Find a species', '查找物种')}
            placeholder={t('Find a species', '查找物种')}
            disabled={busy}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              move(0)
              select(undefined)
            }}
          />
          <button className={css.secondary} type="button" disabled={busy} onClick={refresh}>
            {t('All time · Refresh', '全部历史 · 刷新')}
          </button>
        </form>
        <div className={css.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t('Species', '物种')}</th>
                <th className={css.number}>{t('Finders', '发现人数')}</th>
                <th>{t('Current tier', '当前档')}</th>
                <th>{t('Suggested', '建议档')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.record.speciesId}>
                  <td>
                    <button
                      disabled={busy}
                      aria-pressed={active === row}
                      onClick={() => select(row.record.speciesId)}
                    >
                      <b>{t(row.name.en, row.name.zh)}</b>
                      <small>{row.record.scientificName}</small>
                    </button>
                  </td>
                  <td className={css.number}>{row.finders}</td>
                  <td>{tiers[row.current]}</td>
                  <td>
                    <span>
                      {row.current === row.suggested ? t('Keep', '保留') : tiers[row.suggested]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!active && <div className={css.empty}>{t('No matching species', '没有匹配的物种')}</div>}
        <footer className="row">
          <span>
            {t('Showing ', '显示 ')}
            {active ? start + 1 : 0}-{start + visible.length}
            {t(' of ', ' / ')}
            {matches.length}
          </span>
          <div className={css.actions}>
            <button className={css.secondary} disabled={busy || !start} onClick={() => move(start - 8)}>
              {t('Previous', '上一页')}
            </button>
            <button
              className={css.secondary}
              disabled={busy || start + 8 >= matches.length}
              onClick={() => move(start + 8)}
            >
              {t('Next', '下一页')}
            </button>
          </div>
        </footer>
      </section>
      {active && (
        <Proposal
          key={active.record.speciesId + active.releaseId + ':' + active.version + active.suggested}
          row={active}
          t={t}
          tiers={tiers}
          editing={editing}
          preview={preview}
          refresh={refresh}
        />
      )}
    </div>
  )
}

function Proposal({
  row,
  t,
  tiers,
  editing,
  preview,
  refresh,
}: {
  row: Row
  t: Translate
  tiers: Record<Tier, string>
  editing: Editing
  preview: (record: Species) => void
  refresh: () => void
}) {
  const { record, version, releaseId, finders, cards, current, difficulty } = row
  const name = t(row.name.en, row.name.zh)
  const [rarity, propose] = useState(row.suggested)
  const [result, show] = useState<'kept' | 'created' | 'stale'>()
  const { busy } = editing
  const created = result === 'created'
  function save() {
    editing.request(async (signal) => {
      const { data, response } = await api.POST('/v1/admin/rarity-suggestions/{id}', {
        params: { path: { id: record.speciesId } },
        body: { version, releaseId, rarity },
        signal,
      })
      if (data) show('created')
      else if (response.status === 409) show('stale')
      else editing.failed(response.status)
    })
  }
  function close() {
    if (result !== 'kept') refresh()
    show(undefined)
  }
  const previewDraft = () => {
    show(undefined)
    preview(record)
  }
  return (
    <section>
      <h2>{name}</h2>
      <div className={css.lines}>
        <div>
          {t('Unique finders', '独立发现人数')}
          <b>{finders}</b>
        </div>
        <div>
          {t('Cards held', '当前持有卡数')}
          <b>{cards}</b>
        </div>
      </div>
      {!row.pending && (
        <label>
          {t('Proposed tier', '拟议档位')}
          <select disabled={busy} value={rarity} onChange={(e) => propose(e.target.value as Tier)}>
            {Object.entries(tiers).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div>
        {t('Review note', '复核依据')}
        <div className={styles.note}>
          {difficulty === null
            ? t('No difficulty score.', '暂无收集难度评分。')
            : t('Collection difficulty ', '收集难度 ') + difficulty + ' / 5. '}
          {finders && difficulty !== null
            ? t('Using the initial rating.', '参考初评档位。')
            : t(' Keep until evidence is available.', '样本或评分不足，建议保留。')}
          {t(' Finder thresholds await calibration.', '人数阈值待实测校准。')}
        </div>
      </div>
      <div className="note">
        {t(
          'Review and publish before new cards change. Existing tiers and XP stay unchanged.',
          '审核发布后仅新卡使用新档。旧卡取得档与经验值不变。',
        )}
      </div>
      {row.pending ? (
        <button className={primary} disabled={busy} onClick={previewDraft}>
          {t('Review existing draft', '复核已有草稿')}
        </button>
      ) : (
        <>
          <button className={css.secondary} disabled={busy} onClick={() => show('kept')}>
            {t('Keep current tier', '保留原档')}
          </button>
          <button className={primary} disabled={busy || rarity === current} onClick={save}>
            {rarity === current
              ? t('Select a different tier to draft', '请选择其他档位以建稿')
              : t('Add to draft', '加入草稿')}
          </button>
        </>
      )}
      {result && (
        <Modal
          title={
            created
              ? name + t(' · Draft created', ' · 已建草稿')
              : result === 'kept'
                ? t('Tier retained', '已保留原档')
                : t('Review changed', '复核内容已变化')
          }
          close={close}
        >
          {created ? (
            <>
              <div className={css.lines}>
                <div>
                  {t('Current tier', '当前档')}
                  <b>{tiers[current]}</b>
                </div>
                <div>
                  {t('Proposed tier', '拟议档位')}
                  <b>{tiers[rarity]}</b>
                </div>
              </div>
              <div className="note">
                {t(
                  'Review and publish the draft before new cards use ',
                  '请先审核发布草稿，新卡才会使用',
                )}
                {tiers[rarity]}
                {t('. Existing tiers and XP stay unchanged.', '。旧卡取得档与经验值不变。')}
              </div>
            </>
          ) : (
            <div className="note">
              {result === 'kept'
                ? name +
                  t(' remains ', '保留') +
                  tiers[current] +
                  t('. No draft created.', '。没有创建草稿。')
                : t('Reload the latest catalog and draft.', '请刷新最新目录和草稿。')}
            </div>
          )}
          <div className={css.actions}>
            <button data-cancel className={css.secondary + ' ' + styles.close} onClick={close}>
              {t('Close', '关闭')}
            </button>
            {created && (
              <button className={primary} onClick={previewDraft}>
                {t('Review draft', '复核草稿')}
              </button>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
