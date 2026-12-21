import { canLeave, useLeaveGuard } from '../../_lib/leave-guard'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { Batches } from './batches'
import { navigateSpecies, type SpeciesMenu } from '../../_lib/sections'
import { useEffect, useState } from 'react'
import action from '@darwindex/ui/action.module.css'
import { api } from '../auth'
import { Find, List, Match } from './checks'
import { SourceForm, Sources } from './source'
import { startForm, type Draft, type Result, type Species, type Form } from './identity'
import { Categories } from './categories'
import { SpeciesPage, openSpecies, type SpeciesMode } from './species-page'
import { useEditing } from './editing'
import css from './catalog.module.css'
import ui from './species.module.css'

type Page =
  | { kind: 'batches'; id?: string }
  | { kind: 'list' }
  | { kind: 'categories' }
  | { kind: 'find'; previous?: { query: string; form: Form; sourceId?: string } }
  | { kind: 'check' | 'source'; result: Result; form: Form }
  | { kind: 'detail'; record: Species; previous: Page }

const primary = `primary ${action.primary}`

export function Catalog(
  props: WorkspaceProps & {
    speciesMenu?: SpeciesMenu
    speciesId?: string
    speciesMode?: SpeciesMode
  },
) {
  const { t, lang, email, back, recheck, retry } = props
  const [current, setPage] = useState<Page>({ kind: 'list' })
  const menu = props.speciesMenu
  const pages: Record<SpeciesMenu, Page> = {
    catalog: { kind: 'list' },
    categories: { kind: 'categories' },
    batches: current.kind === 'batches' ? current : { kind: 'batches' },
  }
  const page = menu ? pages[menu] : current
  const [query, setQuery] = useState('')
  const creating =
    !props.speciesId && (page.kind === 'find' || page.kind === 'check' || page.kind === 'source')
  const pendingForm =
    page.kind === 'find'
      ? page.previous?.form
      : page.kind === 'source' || page.kind === 'check'
        ? page.form
        : undefined
  const candidate = page.kind === 'source' || page.kind === 'check' ? page.result.candidate : undefined
  useLeaveGuard(
    creating &&
      !!pendingForm &&
      JSON.stringify(pendingForm) !== JSON.stringify(startForm(query, candidate)),
    t,
  )
  const [revision, refresh] = useState(0)
  const [filter, setFilter] = useState('')
  const [list, setList] = useState<Result>()
  const [waiting, setBusy] = useState(false)
  const editing = useEditing(t, recheck)
  const [categoriesReady, setCategoriesReady] = useState(false)
  function loadCategories() {
    editing.open(undefined, () => setCategoriesReady(true))
  }
  useEffect(() => {
    if (menu === 'categories') loadCategories()
    else setCategoriesReady(false)
  }, [menu, revision])
  const busy = waiting || editing.busy
  const [error, setError] = useState<'invalid' | 'unavailable' | 'conflict'>()

  function go(next: Page) {
    setError(undefined)
    editing.clear()
    if (next.kind === 'list') {
      navigateSpecies('catalog')
    } else {
      if (next.kind === 'batches') navigateSpecies('batches')
      else if (menu || props.speciesId) window.history.pushState(null, '', '/species')
      setPage(next)
    }
    window.scrollTo(0, 0)
  }

  async function request(term: string, receive: (result: Result) => void, draft?: Draft) {
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      const { data, response } = await api.POST('/v1/admin/catalog/identity', {
        body: { query: term, draft },
        signal: AbortSignal.timeout(15000),
      })
      if (data) receive(data)
      else if (response.status === 401 || response.status === 403) recheck()
      else setError(response.status === 400 ? 'invalid' : 'unavailable')
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  function search(term: string) {
    setFilter(term)
    setList(undefined)
    void request(term, setList)
  }
  useEffect(() => {
    if (email && !props.speciesId && !menu && current.kind === 'list')
      window.history.replaceState(null, '', '/species/catalog')
    if (email && menu === 'catalog' && !waiting && !list) search(filter)
    if (menu && menu !== 'batches' && current.kind === 'batches') setPage({ kind: 'list' })
    if (menu && current.kind === 'detail') setPage({ kind: 'list' })
    editing.clear()
    setError(undefined)
  }, [menu, props.speciesId])

  const pending = !email && (
    <main lang={lang}>
      <section className="panel">
        {retry ? (
          <>
            <p role="alert">{t('Unable to check access. Please retry.', '无法核验权限，请重试。')}</p>
            <button className={primary} onClick={retry}>
              {t('Retry', '重试')}
            </button>
          </>
        ) : (
          t('Please wait…', '请稍候…')
        )}
      </section>
    </main>
  )

  if (props.speciesId) {
    const id = props.speciesId
    return (
      <SpeciesPage
        key={id + '/' + props.speciesMode}
        workspace={props}
        id={id}
        record={list?.records.find((item) => encodeURIComponent(item.speciesId) === id)}
        mode={props.speciesMode ?? 'view'}
        pending={pending}
        back={() => catalogList()}
      />
    )
  }
  if (pending) return pending

  function find() {
    const term = query.trim()
    setQuery(term)
    const previous = page.kind === 'find' ? page.previous : undefined
    if (previous && previous.query !== term && !canLeave()) return
    void request(term, (result) => {
      const unchanged = previous?.query === term && previous.sourceId === result.candidate?.sourceId
      go({ kind: 'check', result, form: unchanged ? previous.form : startForm(term, result.candidate) })
    })
  }
  function save(draft: Draft) {
    if (page.kind !== 'source') return
    void request(
      query,
      (result) => {
        const record = result.records[0]
        if (result.status === 'created' && record) {
          setFilter(query)
          setList(result)
          openSpecies(record, 'edit', { created: true })
        } else if (result.status === 'existing') go({ ...page, kind: 'check', result })
        else setError('conflict')
      },
      draft,
    )
  }
  function catalogList(term = filter) {
    go({ kind: 'list' })
    search(term)
  }
  function resetMenu() {
    if (!menu || menu === 'catalog') return catalogList()
    setPage({ kind: 'list' })
    refresh((value) => value + 1)
  }
  function previous() {
    switch (page.kind) {
      case 'batches':
        return catalogList()
      case 'categories':
        return go({ kind: 'list' })
      case 'detail':
        return go(page.previous)
      case 'source':
        return go({ ...page, kind: 'check' })
      case 'check':
        return go({
          kind: 'find',
          previous: { query, form: page.form, sourceId: page.result.candidate?.sourceId },
        })
      case 'find':
        if (canLeave()) go({ kind: 'list' })
        return
      case 'list':
        return back()
    }
  }

  const title = {
    batches: t('Batch drafts', '批量建稿'),
    categories: t('Categories', '分类'),
    list: '',
    find: t('New species', '新建物种'),
    check:
      page.kind === 'check' && page.result.candidate
        ? t('Confirm species', '确认物种')
        : t('Check the match', '核对匹配'),
    source: t('Add a source', '补录出处'),
    detail: t('Sources & Range', '出处与分布'),
  }[page.kind]
  const subtitle = {
    batches: null,
    categories: null,
    list: null,
    find: null,
    check: null,
    source: null,
    detail: page.kind === 'detail' && page.record.scientificName,
  }[page.kind]
  function batches(id?: string) {
    go({ kind: 'batches', id })
  }
  function newSpecies() {
    setQuery(filter)
    go({ kind: 'find' })
  }
  return (
    <main className={css.workspace} lang={lang}>
      <WorkspaceNav
        {...props}
        section="catalog"
        busy={busy}
        canLeave={canLeave}
        reset={resetMenu}
        detail={menu ? undefined : title}
      >
        <div
          key={revision}
          className={creating ? `${css.content} ${ui.workflow} ${ui.creation}` : css.content}
        >
          {page.kind === 'batches' ? (
            <Batches
              t={t}
              id={page.id}
              navigate={batches}
              edit={(record) => openSpecies(record, 'edit')}
              view={(record, id) => go({ kind: 'detail', record, previous: { ...page, id } })}
              recheck={recheck}
              editing={editing}
            />
          ) : page.kind === 'categories' ? (
            <Categories
              t={t}
              editing={editing}
              review={catalogList}
              ready={categoriesReady}
              load={loadCategories}
            />
          ) : (
            <>
              {editing.message}
              {creating ? (
                <>
                  <h1>{t('New species', '新建物种')}</h1>
                  <ol className={ui.steps} aria-label={t('Create a draft', '创建草稿')}>
                    {[
                      ['find', t('Check catalog', '查找物种')],
                      ['check', t('Confirm match', '核对匹配')],
                      ['source', t('Record source', '填写出处')],
                    ].map(([key, label], index) => (
                      <li key={key} aria-current={page.kind === key ? 'step' : undefined}>
                        <span>0{index + 1}</span>
                        {label}
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                page.kind !== 'list' && (
                  <div className="row">
                    <div>
                      <h1>{title}</h1>
                      <p>{subtitle}</p>
                    </div>
                    <button className={css.secondary} onClick={previous} disabled={busy}>
                      {t('Back', '返回')}
                    </button>
                  </div>
                )
              )}
              {busy && <p role="status">{t('Please wait…', '请稍候…')}</p>}
              {error && (
                <p role="alert">
                  {
                    {
                      invalid: t(
                        'Check the names, provider, source ID and HTTPS link.',
                        '请核对学名、资料提供方、外部编号和 HTTPS 链接。',
                      ),
                      unavailable: t(
                        'Unable to confirm the result. Please retry.',
                        '无法确认结果，请重试。',
                      ),
                      conflict: t(
                        'Conflicting identity. Check the synonyms and source ID before retrying.',
                        '物种信息不匹配。请核对其他学名和外部编号后重试。',
                      ),
                    }[error]
                  }
                </p>
              )}
              {page.kind === 'list' && (
                <List
                  editing={editing}
                  t={t}
                  filter={filter}
                  setFilter={setFilter}
                  create={newSpecies}
                  busy={busy}
                  result={list}
                  search={search}
                  view={(record) => openSpecies(record, 'view', { filtered: list?.status !== 'list' })}
                  edit={(record) => openSpecies(record, 'edit', { filtered: list?.status !== 'list' })}
                />
              )}
              {page.kind === 'find' && (
                <Find back={previous} t={t} query={query} setQuery={setQuery} find={find} busy={busy} />
              )}
              {page.kind === 'check' && (
                <Match
                  t={t}
                  result={page.result}
                  query={query}
                  back={previous}
                  view={(record) => openSpecies(record, 'view')}
                  enter={() => go({ ...page, kind: 'source' })}
                />
              )}
              {page.kind === 'source' && (
                <SourceForm
                  t={t}
                  query={query}
                  form={page.form}
                  change={(form) => {
                    setError(undefined)
                    setPage({ ...page, form })
                  }}
                  candidate={!!page.result.candidate}
                  busy={busy}
                  back={previous}
                  save={save}
                />
              )}
              {page.kind === 'detail' && (
                <>
                  <div>
                    <button
                      className={primary}
                      onClick={() => openSpecies(page.record, 'edit')}
                      disabled={busy}
                    >
                      {t('Edit', '编辑')}
                    </button>
                  </div>
                  <Sources t={t} record={page.record} />
                </>
              )}
            </>
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
