import { PageTitle } from '../../_ui/page-title'
import { Pending } from '../../_ui/read-state'
import { scrollToContentStart } from '../../_lib/scroll'
import { Button } from '../../_ui/base/button'
import { canLeave, useLeaveGuard } from '../../_lib/leave-guard'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { navigateSpecies, type SpeciesMenu } from '../../_lib/sections'
import { useEffect, useState } from 'react'
import { api } from '../auth'
import { Library, type LibraryView } from './library'
import { Find, Match } from './checks'
import { SourceForm } from './source'
import { startForm, type Draft, type Result, type Form } from './identity'
import { Categories } from './categories'
import { SpeciesPage, openSpecies, type SpeciesMode } from './species-page'
import { useEditing } from './editing'
import css from './catalog.module.css'
import ui from './species.module.css'

type Page =
  | { kind: 'list' }
  | { kind: 'categories' }
  | { kind: 'find'; previous?: { query: string; form: Form; candidate: Result['candidate'] } }
  | { kind: 'check' | 'source'; result: Result; form: Form }

function defaultView(query = ''): LibraryView {
  return { query, tab: 0, tier: '', category: '', offset: 0 }
}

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
  }
  const page = menu ? pages[menu] : current
  const [query, setQuery] = useState('')
  const creating =
    !props.speciesId && (page.kind === 'find' || page.kind === 'check' || page.kind === 'source')
  const pendingForm =
    page.kind === 'find'
      ? page.previous
      : page.kind === 'source' || page.kind === 'check'
        ? { query, form: page.form, candidate: page.result.candidate }
        : undefined
  useLeaveGuard(
    creating &&
      !!pendingForm &&
      JSON.stringify(pendingForm.form) !==
        JSON.stringify(startForm(pendingForm.query, pendingForm.candidate)),
    t,
  )
  const [revision, refresh] = useState(0)
  const [view, remember] = useState(() => defaultView())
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
      if (menu || props.speciesId) window.history.pushState(null, '', '/species')
      setPage(next)
    }
    scrollToContentStart()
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

  useEffect(() => {
    if (email && !props.speciesId && !menu && current.kind === 'list')
      window.history.replaceState(null, '', '/species/catalog')

    editing.clear()
    setError(undefined)
  }, [menu, props.speciesId])

  const pending = !email && (
    <main lang={lang}>
      <section className="panel">
        {retry ? (
          <>
            <p role="alert">{t('Unable to check access. Please retry.', '无法核验权限，请重试。')}</p>
            <Button onClick={retry}>{t('Retry', '重试')}</Button>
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
        mode={props.speciesMode ?? 'edit'}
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
      const unchanged =
        previous?.query === term && previous.candidate?.sourceId === result.candidate?.sourceId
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
          remember(defaultView(query))
          setList(result)
          openSpecies(record, 'edit', { created: true })
        } else if (result.status === 'existing') go({ ...page, kind: 'check', result })
        else setError('conflict')
      },
      draft,
    )
  }
  function catalogList(term?: string) {
    go({ kind: 'list' })
    if (term !== undefined) remember(defaultView(term))
    setList(undefined)
  }
  function resetMenu() {
    if (menu !== 'categories') {
      refresh((n) => n + 1)
      return catalogList('')
    }
    setPage({ kind: 'list' })
    refresh((value) => value + 1)
  }
  function previous() {
    switch (page.kind) {
      case 'categories':
        return go({ kind: 'list' })
      case 'source':
        return go({ ...page, kind: 'check' })
      case 'check':
        return go({
          kind: 'find',
          previous: { query, form: page.form, candidate: page.result.candidate },
        })
      case 'find':
        if (canLeave()) go({ kind: 'list' })
        return
      case 'list':
        return back()
    }
  }

  function newSpecies() {
    setQuery(view.query)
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
        detail={creating ? t('New species', '新建物种') : undefined}
      >
        <div
          key={revision}
          className={creating ? `${css.content} ${ui.workflow} ${ui.creation}` : css.content}
        >
          {page.kind === 'categories' ? (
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
                  <PageTitle title={t('New species', '新建物种')} />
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
              ) : null}
              {busy && <Pending>{t('Please wait…', '请稍候…')}</Pending>}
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
                <Library
                  editing={editing}
                  t={t}
                  initial={view}
                  remember={remember}
                  manual={newSpecies}
                  recheck={recheck}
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
                  view={(record) => openSpecies(record, 'edit')}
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
            </>
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
