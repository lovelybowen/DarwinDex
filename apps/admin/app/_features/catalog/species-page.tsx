import { useEffect, useState, type ReactNode } from 'react'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { api } from '../auth'
import { canLeave } from '../../_lib/leave-guard'
import { Preview, useReviewProgress } from './preview'
import { useEditing, type Review } from './editing'
import { Editor, editorTab, type Tab } from './editor'
import type { Species } from './identity'
import css from './catalog.module.css'

export type SpeciesMode = 'view' | 'edit' | 'preview'

export function openSpecies(
  record: Pick<Species, 'speciesId' | 'scientificName'>,
  mode: SpeciesMode,
  {
    filtered = true,
    created = false,
    language,
    tab = 'guide',
  }: { filtered?: boolean; created?: boolean; language?: 'zh' | 'en'; tab?: Tab } = {},
) {
  // The unfiltered identity lookup only returns the first 50 records.
  const query = new URLSearchParams()
  if (filtered) query.set('name', record.scientificName)
  if (language) query.set('lang', language)
  if (mode !== 'preview' || tab !== 'guide') query.set('tab', tab)
  const path = '/species/catalog/' + encodeURIComponent(record.speciesId)
  const url = path + (mode === 'view' ? '' : '/' + mode) + (query.size ? '?' + query : '')
  if (created) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  window.scrollTo(0, 0)
}

export function SpeciesPage({
  workspace,
  id,
  record,
  mode,
  pending,
  back,
}: {
  workspace: WorkspaceProps
  id: string
  record?: Species
  mode: SpeciesMode
  pending: ReactNode
  back: () => void
}) {
  const { t, lang, recheck } = workspace
  const progress = useReviewProgress()
  const editing = useEditing(t, recheck)
  const [loaded, setLoaded] = useState<{ record: Species; review?: Review }>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      let item = record
      if (!item) {
        const query = new URLSearchParams(window.location.search).get('name') ?? ''
        const { data, response } = await api.POST('/v1/admin/catalog/identity', {
          body: { query },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        })
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) return recheck()
        item = data?.records.find((row) => encodeURIComponent(row.speciesId) === id)
      }
      if (!item) return setFailed(true)
      const language = new URLSearchParams(window.location.search).get('lang')
      editing.open(
        item,
        (review) => {
          if (controller.signal.aborted) return
          if (language === 'en' || language === 'zh') editing.setLanguage(language)
          setLoaded({ record: item, review })
        },
        mode === 'preview',
      )
    }
    setFailed(false)
    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])

  if (pending) return pending
  return (
    <main className={css.workspace} lang={lang}>
      <WorkspaceNav
        {...workspace}
        section="catalog"
        busy={editing.busy}
        canLeave={canLeave}
        reset={back}
        detail={loaded?.record.scientificName ?? t('Catalog', '图鉴')}
      >
        <div className={css.content}>
          {loaded?.review ? (
            <Preview
              progress={progress}
              record={loaded.record}
              editing={editing}
              t={t}
              initial={loaded.review}
              back={() =>
                canLeave() &&
                openSpecies(loaded.record, 'edit', { language: editing.language, tab: editorTab(false) })
              }
              onPublished={back}
            />
          ) : loaded ? (
            <Editor
              record={loaded.record}
              t={t}
              editing={editing}
              back={() => {
                if (canLeave()) back()
              }}
              mode={mode === 'view' ? 'view' : 'edit'}
              switchMode={(tab) =>
                openSpecies(loaded.record, mode === 'view' ? 'edit' : 'view', {
                  tab,
                  filtered: new URLSearchParams(window.location.search).has('name'),
                })
              }
              preview={(tab) =>
                canLeave() && openSpecies(loaded.record, 'preview', { language: editing.language, tab })
              }
            />
          ) : failed || editing.message ? (
            <>
              {editing.message ?? (
                <p role="alert">
                  {t(
                    'Species unavailable. Return to the catalog and search again.',
                    '无法加载该物种，请返回图鉴重新搜索。',
                  )}
                </p>
              )}
              <div className={css.actions}>
                <button className={css.secondary} onClick={back}>
                  {t('Back', '返回')}
                </button>
                <button className={css.secondary} onClick={() => setAttempt(attempt + 1)}>
                  {t('Retry', '重试')}
                </button>
              </div>
            </>
          ) : (
            <p role="status">{t('Please wait…', '请稍候…')}</p>
          )}
        </div>
      </WorkspaceNav>
    </main>
  )
}
