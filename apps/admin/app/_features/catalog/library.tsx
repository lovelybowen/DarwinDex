import { Badge } from '../../_ui/base/badge'
import { Pencil, Send, Search, RotateCcw } from 'lucide-react'
import { NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { NativeSelect } from '../../_ui/base/native-select'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Button } from '../../_ui/base/button'
import { Input } from '../../_ui/base/input'
import { ListPager } from '../../_ui/list-pager'
import { usePagination } from './use-list-page'
import { Plus } from 'lucide-react'
import { speciesMenus } from '../../_lib/sections'
import { IntakeDialog, type Intake } from './batches'
import { Progress } from './batch-progress'
import { Finders, useCounts } from './finders'
import { useEffect, useState } from 'react'
import { api } from '../auth'
import { Modal, type Editing } from './editing'
import type { Translate } from './identity'
import { useAvailability } from './use-publication'
import { AvailabilityAction } from './catalog-confirmation'
import { useLibrary, type Entry } from './library-data'
import { publishBatch } from './approval'
import { openSpecies } from './navigation'
import css from './catalog.module.css'
import ui from './species.module.css'
import s from './library.module.css'

function tiers(t: Translate) {
  return {
    common: t('Common', '普通'),
    uncommon: t('Uncommon', '不常见'),
    rare: t('Rare', '稀有'),
    epic: t('Epic', '史诗'),
    legendary: t('Legendary', '传说'),
  }
}
function Picture({ item }: { item: Entry }) {
  const [image, set] = useState<string>()
  useEffect(() => {
    if (!item.image) return
    const ctrl = new AbortController()
    void api
      .GET('/v1/admin/drafts/{id}/assets', {
        params: { path: { id: item.record.speciesId } },
        signal: ctrl.signal,
      })
      .then(({ data }) => {
        if (data?.version === item.assets) set(data.selected?.silhouette)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [item.assets, item.image, item.record.speciesId])
  return (
    <span className={s.picture}>
      {image ? <img src={'data:image/png;base64,' + image} alt="" /> : '—'}
    </span>
  )
}
function eligible(e: Entry) {
  return (
    !!e.review &&
    !e.running &&
    !e.review.blockers.length &&
    !e.review.warnings?.length &&
    !e.review.retest
  )
}
function key(e: Entry) {
  return [e.record.speciesId, e.version, e.assets, e.review?.revision].join(':')
}
export type LibraryView = { query: string; tab: number; category: string; tier: string; offset: number }
export function Library({
  t,
  editing,
  manual,
  recheck,
  initial,
  remember,
}: {
  t: Translate
  editing: Editing
  manual: () => void
  recheck: () => void
  initial: LibraryView
  remember: (view: LibraryView) => void
}) {
  const { entries, categories, error, refresh, work, duplicates, track } = useLibrary()
  const [input, open] = useState<Intake>()
  const counts = useCounts(editing)
  const availability = useAvailability(refresh)
  const [tab, choose] = useState(initial.tab)
  const [query, search] = useState(initial.query)
  const [category, filter] = useState(initial.category)
  const [tier, rank] = useState(initial.tier)
  const [selected, pick] = useState<string[]>([])
  const [confirm, ask] = useState(false)
  const [notice, say] = useState('')
  const [busy, wait] = useState(false)
  const [unknown, hold] = useState(() => sessionStorage.getItem('catalog-bulk-operation'))
  const labels = [
    t('All', '全部物种'),
    t('Generating', '生成中'),
    t('To review', '待审核'),
    t('Needs attention', '异常'),
    t('Published', '已发布'),
    t('Paused', '已暂停'),
  ]
  const rows = entries ?? []
  const linked = new Map(work.filter((w) => w.row.species).map((w) => [w.row.species!.speciesId, w]))
  const extra = work.filter(
    (w) => !w.row.species || !rows.some((e) => e.record.speciesId === w.row.species?.speciesId),
  )
  const term = query.trim().toLowerCase()
  const unlisted = (i: number) =>
    extra
      .filter(({ row }) => !category && !tier && row.name.toLowerCase().includes(term))
      .filter(({ row }) => !i || i === (row.state === 'queued' || row.state === 'pending' ? 1 : 3))
  const incoming = unlisted(tab)
  function phase(e: Entry) {
    const job = linked.get(e.record.speciesId)
    if (job && e.pending && (!e.review || e.review.blockers.length))
      return job.row.state === 'pending' ? 1 : 3
    return e.running
      ? 1
      : e.pending
        ? !e.review || e.review.blockers.length
          ? 3
          : 2
        : e.record.state === 'paused'
          ? 5
          : 4
  }
  function matches(e: Entry, i: number) {
    return (
      !i ||
      phase(e) === i ||
      (i === 4 && e.record.state === 'published') ||
      (i === 5 && e.record.state === 'paused')
    )
  }
  const filtered = rows.filter(
    (e) =>
      (!category || category === e.category) &&
      (!tier || tier === e.rarity) &&
      [
        e.record.speciesId,
        e.record.scientificName,
        e.name.en,
        e.name.zh,
        ...e.record.synonyms,
        ...e.record.sourceIds,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
  )
  const shown = filtered.filter((e) => matches(e, tab))
  const { rows: page, pager, resetPage } = usePagination([...incoming, ...shown], 10, initial.offset)
  function inspect(record: Entry['record']) {
    remember({ query, tab, category, tier, offset: pager.first })
    openSpecies(record, 'edit')
  }
  const valid = shown.filter(eligible)
  const chosen = valid.filter((e) => selected.includes(key(e)))
  const levels = tiers(t)
  async function publish() {
    wait(true)
    try {
      if (unknown) {
        const { data, response } = await api.GET('/v1/admin/operations/{id}', {
          params: { path: { id: unknown } },
        })
        if (!data || 'rows' in data) {
          if (response.status === 404) sessionStorage.removeItem('catalog-bulk-operation')
          throw Error()
        }
        if (data.status === 'preview') {
          const result = await api.POST('/v1/admin/releases', {
            body: { id: data.id, base: data.base, selection: data.selection, confirmed: true },
          })
          if (!result.data) throw Error()
          data.status = result.data.status
        }
        sessionStorage.removeItem('catalog-bulk-operation')
        if (data.status !== 'published') throw Error()
      } else {
        if (!chosen.length || chosen.length !== selected.length) throw Error()
        await publishBatch(
          chosen.map((e) => ({ id: e.record.speciesId, review: e.review! })),
          AbortSignal.timeout(120000),
        )
      }
      say(t('Published', '发布成功'))
    } catch {
      say(t('Check the release and refresh the selection.', '请核对发布结果并重新选择。'))
    } finally {
      wait(false)
      hold(sessionStorage.getItem('catalog-bulk-operation'))
      ask(false)
      pick([])
      refresh()
      void availability.refresh()
    }
  }
  return (
    <>
      <div className={s.library}>
        {input && (
          <IntakeDialog
            t={t}
            input={input}
            manual={manual}
            editing={editing}
            recheck={recheck}
            close={() => open(undefined)}
            completed={(id) => {
              if (input.kind === 'new') {
                choose(0)
                filter('')
                rank('')
                search('')
                resetPage()
              }
              pick([])
              track(id)
              refresh()
              open(undefined)
            }}
          />
        )}
        {duplicates.length > 0 && (
          <div className={s.bar} role="status">
            <div className={s.controls}>
              <small>
                {t('Duplicates skipped', '重复已跳过')} · {duplicates.length}
              </small>
              {duplicates.map(({ row }) =>
                row.species ? (
                  <Button key={row.line} variant="outline" onClick={() => inspect(row.species!)}>
                    {row.name}
                  </Button>
                ) : (
                  <small key={row.line}>{row.name}</small>
                ),
              )}
            </div>
            <Button variant="outline" onClick={() => track(undefined)}>
              {t('Dismiss', '关闭')}
            </Button>
          </div>
        )}
        <PageTitle title={t(speciesMenus[0].en, speciesMenus[0].zh)} />
        <div className={s.top}>
          <nav className={s.tabs} aria-label={t('Status', '状态')}>
            {labels.map((l, i) => (
              <button
                key={l}
                aria-pressed={tab === i}
                onClick={() => {
                  choose(i)
                  pick([])
                  resetPage()
                }}
              >
                {l} <span>{filtered.filter((e) => matches(e, i)).length + unlisted(i).length}</span>
              </button>
            ))}
          </nav>
          <Button disabled={busy || editing.busy} onClick={() => open({ kind: 'new' })}>
            <Plus data-icon="inline-start" />
            {t('New species', '新建物种')}
          </Button>
        </div>
        <section className={css.list + ' ' + css.categoryList}>
          <form
            className={css.search + ' ' + s.tools}
            onSubmit={(event) => event.preventDefault()}
            onChange={() => {
              pick([])
              resetPage()
            }}
          >
            <div className={css.searchBox}>
              <Search aria-hidden size={16} />
              <Input
                type="search"
                aria-label={t('Search catalog', '搜索物种')}
                placeholder={t('Name, scientific name or ID', '名称、学名或编号')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <NativeSelect
              aria-label={t('Category', '分类')}
              value={category}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{t('All categories', '全部分类')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.en, c.zh)}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label={t('Rarity', '稀有度')}
              value={tier}
              onChange={(e) => rank(e.target.value)}
            >
              <option value="">{t('All tiers', '全部稀有度')}</option>
              {Object.entries(levels).map(([k, l]) => (
                <option value={k} key={k}>
                  {l}
                </option>
              ))}
            </NativeSelect>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!query && !category && !tier && !tab}
              aria-label={t('Reset filters', '重置筛选')}
              title={t('Reset filters', '重置筛选')}
              onClick={() => {
                choose(0)
                search('')
                filter('')
                rank('')
                pick([])
                resetPage()
              }}
            >
              <RotateCcw />
            </Button>
          </form>
          {(unknown || valid.length > 0) && (
            <div className={s.bulk}>
              {!unknown && valid.length > 0 && (
                <label className={s.selection}>
                  <input
                    type="checkbox"
                    checked={chosen.length === valid.length}
                    onChange={(e) => pick(e.target.checked ? valid.map(key) : [])}
                  />
                  {t('Select all passing', '全选质检通过项')} · {valid.length}
                </label>
              )}
              <div className={ui.buttons}>
                {unknown ? (
                  <Button variant="outline" disabled={busy} onClick={publish}>
                    {t('Resume original publication', '核对并继续原发布请求')}
                  </Button>
                ) : (
                  valid.length > 0 && (
                    <Button
                      variant="outline"
                      disabled={busy || error || !chosen.length}
                      onClick={() => ask(true)}
                    >
                      <Send data-icon="inline-start" />
                      {t('Publish selected', '批量发布')} ({chosen.length})
                    </Button>
                  )
                )}
              </div>
            </div>
          )}
          <Table
            containerClassName={css.scroll}
            className={css.categories + ' ' + s.table}
            aria-label={t('Species catalog', '物种库')}
          >
            <TableHeader>
              <TableRow>
                <TableHead>{t('Species', '物种')}</TableHead>
                <TableHead>{t('Category', '分类')}</TableHead>
                <TableHead>{t('Rarity', '稀有度')}</TableHead>
                <TableHead className={css.number}>OVR</TableHead>
                <TableHead className={css.number}>
                  <Finders t={t} />
                </TableHead>
                <TableHead className={css.number}>{t('Cards', '持有卡数')}</TableHead>
                <TableHead>{t('Status', '状态')}</TableHead>
                <TableHead>{t('Actions', '操作')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.map((e) => {
                if ('row' in e)
                  return (
                    <TableRow className={s.job} key={e.id + ':' + e.row.line}>
                      <TableCell>{e.row.name}</TableCell>
                      <TableCell colSpan={5} />
                      <TableCell>
                        {labels[e.row.state === 'queued' || e.row.state === 'pending' ? 1 : 3]}
                      </TableCell>
                      <TableCell>
                        <Progress work={e} t={t} open={open} refresh={refresh} />
                      </TableCell>
                    </TableRow>
                  )
                const edit = () => inspect(e.record)
                const r = e.record,
                  id = r.speciesId
                const job = linked.get(id)
                const c = categories.find((c) => c.id === e.category)
                const count = counts?.find((x) => x.record.speciesId === id)
                const control = availability.catalog?.availability.find((a) => a.id === id)
                const score = e.stats?.every((n) => n !== null)
                  ? Math.round(e.stats.reduce((a, n) => a + n, 0) / 6)
                  : '—'
                return (
                  <TableRow key={key(e)} data-selected={selected.includes(key(e))}>
                    <TableCell>
                      <div className={s.identity}>
                        <span className={s.check}>
                          {eligible(e) && (
                            <input
                              type="checkbox"
                              aria-label={r.scientificName}
                              checked={selected.includes(key(e))}
                              onChange={(event) =>
                                pick(
                                  event.target.checked
                                    ? [...selected, key(e)]
                                    : selected.filter((k) => k !== key(e)),
                                )
                              }
                            />
                          )}
                        </span>
                        <button type="button" className={s.name} onClick={edit}>
                          <Picture item={e} />
                          <span>
                            <b>
                              {t(e.name.en, e.name.zh) || t(e.name.zh, e.name.en) || r.scientificName}
                              {e.name.en && e.name.zh && (
                                <span className="inline-block font-normal text-muted-foreground">
                                  {' '}
                                  · {t(e.name.zh, e.name.en)}
                                </span>
                              )}
                            </b>
                            {(e.name.en || e.name.zh) && <small>{r.scientificName}</small>}
                            {r.synonyms.some((x) => x.toLowerCase() === query.trim().toLowerCase()) && (
                              <small>{t('Synonym', '其他学名')}</small>
                            )}
                          </span>
                        </button>
                      </div>
                    </TableCell>
                    <TableCell data-label={t('Category', '分类')}>{c ? t(c.en, c.zh) : '—'}</TableCell>
                    <TableCell data-label={t('Rarity', '稀有度')}>
                      {e.rarity ? levels[e.rarity] : '—'}
                    </TableCell>
                    <TableCell className={css.number} data-label="OVR">
                      {score}
                    </TableCell>
                    <TableCell className={css.number} data-label={t('Finders', '发现人数')}>
                      {count?.finders ?? 0}
                    </TableCell>
                    <TableCell className={css.number} data-label={t('Cards', '持有卡数')}>
                      {count?.cards ?? 0}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className="max-w-full h-auto whitespace-normal"
                        variant={
                          eligible(e) || phase(e) === 4
                            ? 'success'
                            : phase(e) === 3
                              ? 'destructive'
                              : phase(e) === 1
                                ? 'secondary'
                                : 'outline'
                        }
                      >
                        {phase(e) === 2
                          ? eligible(e)
                            ? t('Passed', '质检通过')
                            : t('Check warnings', '存疑')
                          : labels[phase(e)]}
                      </Badge>
                      {e.pending && r.state !== 'draft' && (
                        <small>
                          {labels[r.state === 'paused' ? 5 : 4]} ·{' '}
                          {t('Unpublished changes', '有待发布修改')}
                        </small>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className={css.rowActions}>
                        {job && e.pending && (phase(e) === 1 || phase(e) === 3) && (
                          <Progress work={job} t={t} open={open} refresh={refresh} />
                        )}
                        <Button size="sm" variant="link" onClick={edit}>
                          <Pencil data-icon="inline-start" />
                          {t('Edit', '编辑')}
                        </Button>
                        {control && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className={control.paused ? css.resume : css.pause}
                            onClick={() => availability.select(control)}
                          >
                            {control.paused
                              ? t('Resume collection', '恢复收集')
                              : t('Pause collection', '暂停收集')}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {error ? (
            <Button variant="outline" onClick={refresh}>
              {t('Load failed · Retry', '加载失败，点击重试')}
            </Button>
          ) : !entries ? (
            <Pending>{t('Loading…', '加载中…')}</Pending>
          ) : !shown.length && !incoming.length ? (
            <NoResults>{t('No matching species', '没有匹配的物种')}</NoResults>
          ) : null}
          {notice && <p role="status">{notice}</p>}
          <ListPager {...pager} t={t} className={ui.paging} />
        </section>
        <AvailabilityAction t={t} controls={availability} editing={editing} />
        {confirm && (
          <Modal title={t('Confirm publication', '确认发布')} close={() => !busy && ask(false)}>
            <ul className="m-0 grid max-h-[40dvh] list-none gap-2 overflow-y-auto p-0">
              {chosen.map((e) => (
                <li
                  key={key(e)}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <b>{t(e.name.en, e.name.zh)}</b>
                  <i className="text-muted-foreground">{e.record.scientificName}</i>
                </li>
              ))}
            </ul>
            <p>{t('Only new cards use changed tiers.', '稀有度变更仅对新卡生效。')}</p>
            <div className="flex flex-wrap justify-end gap-3 border-t pt-4">
              <Button variant="outline" data-cancel disabled={busy} onClick={() => ask(false)}>
                {t('Cancel', '取消')}
              </Button>
              <Button disabled={busy || !chosen.length || error} onClick={publish}>
                {busy ? t('Publishing…', '发布中…') : t('Confirm publication', '确认发布')}
              </Button>
            </div>
          </Modal>
        )}
      </div>
    </>
  )
}
