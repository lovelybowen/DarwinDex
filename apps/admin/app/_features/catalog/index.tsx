import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { Batches } from './batches'
import type { OpenSection } from './sections'
import { PublishCatalog } from './publication'
import { useEffect, useState } from 'react'
import action from '@darwindex/ui/action.module.css'
import { api } from '../auth'
import { Find, List, Match } from './checks'
import { SourceForm, Sources } from './source'
import { startForm, type Draft, type Result, type Species, type Form } from './identity'
import { Categories } from './categories'
import { Editor } from './editor'
import { useEditing, type Review } from './editing'
import css from './catalog.module.css'

type Page =
  | { kind: 'batches'; id?: string; history: boolean }
  | { kind: 'release'; history: boolean; initial?: string }
  | { kind: 'list' | 'rarity' }
  | { kind: 'categories' }
  | { kind: 'editor'; record: Species; preview?: Review; previous: Page }
  | { kind: 'find'; previous?: { query: string; form: Form; sourceId?: string } }
  | { kind: 'check' | 'source'; result: Result; form: Form }
  | { kind: 'detail'; record: Species; saved?: boolean; previous: Page }

const primary = `primary ${action.primary}`

export function Catalog(props: WorkspaceProps) {
  const { t, lang, email, back, recheck, retry } = props
  const [page, setPage] = useState<Page>({ kind: 'list' })
  const [filter, setFilter] = useState('')
  const [list, setList] = useState<Result>()
  const [query, setQuery] = useState('')
  const [waiting, setBusy] = useState(false)
  const editing = useEditing(t, recheck)
  const busy = waiting || editing.busy
  const [error, setError] = useState<'invalid' | 'unavailable' | 'conflict'>()

  function go(next: Page) {
    setError(undefined)
    editing.clear()
    setPage(next)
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
    if (email) search('')
  }, [])

  if (!email)
    return (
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

  function find() {
    const term = query.trim()
    setQuery(term)
    const previous = page.kind === 'find' ? page.previous : undefined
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
          go({ kind: 'detail', record, saved: true, previous: { kind: 'list' } })
        } else if (result.status === 'existing') go({ ...page, kind: 'check', result })
        else setError('conflict')
      },
      draft,
    )
  }
  function open(record: Species) {
    go({ kind: 'detail', record, previous: page })
  }
  function catalogList(term = filter) {
    go({ kind: 'list' })
    search(term)
  }
  const openSection: OpenSection = (section) => {
    switch (section) {
      case 'list':
        return catalogList()
      case 'categories':
        if (page.kind !== 'categories') editing.open(undefined, () => go({ kind: 'categories' }))
        return
      case 'batches':
        return batches()
      case 'history':
      case 'select':
        return go({ kind: 'release', history: section === 'history' })
      case 'rarity':
        return go({ kind: 'rarity' })
    }
  }
  function previous() {
    switch (page.kind) {
      case 'rarity':
      case 'batches':
        return catalogList()
      case 'release':
      case 'categories':
        return go({ kind: 'list' })
      case 'editor':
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
        return go({ kind: 'list' })
      case 'list':
        return back()
    }
  }

  function edit(record: Species) {
    editing.open(record, () => go({ kind: 'editor', record, previous: page }))
  }
  const species = t('Species', '物种')
  const title = {
    batches:
      page.kind === 'batches' && page.history
        ? t('Batch history', '批次历史')
        : t('Batch drafts', '批量建稿'),
    release: t('Publish Catalog', '发布图鉴'),
    categories: t('Categories', '分类'),
    editor: page.kind === 'editor' ? page.record.scientificName : '',
    list: species,
    rarity: t('Rarity Review', '调档复核'),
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
    release: null,
    categories: null,
    editor: null,
    rarity: t(
      'One lifetime first save per account. Deleting and collecting again adds no finder.',
      '每个账号仅统计首次有效入鉴。删卡重收仍只算一人。',
    ),
    list: t('Search all species or browse the latest 50 records.', '搜索全部物种或查看最近 50 条记录。'),
    find: t('Enter a scientific name to prepare a draft for review.', '输入学名，准备创建草稿。'),
    check: t('Confirm the identity before creating a draft.', '创建草稿前请确认物种身份。'),
    source: t('Check the scientific name before attaching a record.', '补录前请核对学名。'),
    detail: page.kind === 'detail' && page.record.scientificName,
  }[page.kind]
  function batches(history = false, id?: string) {
    go({ kind: 'batches', history, id })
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
        reset={() => catalogList()}
        detail={page.kind === 'list' ? undefined : title}
      >
        <div className={css.content}>
          {page.kind === 'batches' ? (
            <Batches
              t={t}
              title={title}
              history={page.history}
              id={page.id}
              navigate={batches}
              openSection={openSection}
              edit={(record, id) =>
                editing.open(record, () => go({ kind: 'editor', record, previous: { ...page, id } }))
              }
              view={(record, id) => go({ kind: 'detail', record, previous: { ...page, id } })}
              create={newSpecies}
              recheck={recheck}
              editing={editing}
            />
          ) : page.kind === 'release' ? (
            <PublishCatalog
              t={t}
              history={page.history}
              initial={page.initial}
              recheck={recheck}
              back={() => catalogList()}
              repair={catalogList}
              openSection={openSection}
              editing={editing}
            />
          ) : page.kind === 'categories' ? (
            <Categories t={t} editing={editing} openSection={openSection} review={catalogList} />
          ) : page.kind === 'editor' ? (
            <Editor
              initial={page.preview}
              release={() => go({ kind: 'release', history: false, initial: page.record.speciesId })}
              t={t}
              editing={editing}
              back={previous}
              record={page.record}
            />
          ) : (
            <>
              {editing.message}
              <div className="row">
                <div>
                  <h1>{title}</h1>
                  <p>{subtitle}</p>
                </div>
                {page.kind === 'list' ? (
                  <div className="row">
                    <button className={css.secondary} disabled={busy} onClick={() => batches()}>
                      {t('Batch drafts', '批量建稿')}
                    </button>
                    <button className={primary} disabled={busy} onClick={newSpecies}>
                      {t('New species', '新建物种')}
                    </button>
                  </div>
                ) : (
                  <div className="row">
                    <button className={css.secondary} onClick={previous} disabled={busy}>
                      {page.kind === 'find' ? t('Cancel', '取消') : t('Back', '返回')}
                    </button>
                    {page.kind === 'source' && (
                      <button className={primary} form="source" disabled={busy}>
                        {t('Save draft', '保存草稿')}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {(page.kind === 'find' || page.kind === 'check') && (
                <div className={css.path}>
                  <span>01</span>
                  <div aria-current={page.kind === 'find' ? 'step' : undefined}>
                    {t('Find species', '查找物种')}
                  </div>
                  <span>02</span>
                  <div aria-current={page.kind === 'check' ? 'step' : undefined}>
                    {t('Confirm sources', '核对出处')}
                  </div>
                </div>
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
              {(page.kind === 'list' || page.kind === 'rarity') && (
                <List
                  reviewing={page.kind === 'rarity'}
                  openSection={openSection}
                  editing={editing}
                  preview={(record) =>
                    editing.open(
                      record,
                      (preview) => go({ kind: 'editor', record, previous: page, preview }),
                      true,
                    )
                  }
                  t={t}
                  filter={filter}
                  setFilter={setFilter}
                  busy={busy}
                  result={list}
                  search={search}
                  view={open}
                  edit={edit}
                />
              )}
              {page.kind === 'find' && (
                <Find t={t} query={query} setQuery={setQuery} find={find} busy={busy} />
              )}
              {page.kind === 'check' && (
                <Match
                  t={t}
                  result={page.result}
                  query={query}
                  view={open}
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
                  save={save}
                />
              )}
              {page.kind === 'detail' && (
                <>
                  {page.saved && <p role="status">{t('Draft saved', '草稿已保存')}</p>}
                  <div>
                    <button className={primary} onClick={() => edit(page.record)} disabled={busy}>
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
