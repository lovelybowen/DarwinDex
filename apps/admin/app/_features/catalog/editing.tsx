import { useEffect, useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import action from '@darwindex/ui/action.module.css'
import { api } from '../auth'
import type { Translate, Species } from './identity'

export type Generation = components['schemas']['GenerationResult']
export type Generate = components['schemas']['GenerationRequest']
export type Assets = components['schemas']['AssetResult']
type Change = components['schemas']['AssetChange']
export type Draw = { action: 'draw'; version: number; requestId: string }
export type Category = components['schemas']['Category']
export type Fields = Omit<Category, 'version' | 'id' | 'species'>
export type Revision = components['schemas']['DraftResult']
export type Content = Revision['content']
export { axes } from '@darwindex/ui/stats'
export type Review = components['schemas']['QualityResult']
export type Decision = NonNullable<Review['decision']>
export const primary = `primary ${action.primary}`

export { Modal } from '../../_ui/modal'

export function useEditing(t: Translate, recheck: () => void) {
  const [categories, setCategories] = useState<Category[]>([])
  const [language, setLanguage] = useState<'en' | 'zh'>('en')
  const [categoryForm, setCategoryForm] = useState<{ selected: Category; fields: Fields }>()
  const [creation, setCreation] = useState<Fields & { requestId: string }>()
  const [assets, setAssets] = useState<Assets>()
  const [saved, setSaved] = useState<Content>()
  const [draft, setDraft] = useState<Revision>()
  const dirty = !!draft && JSON.stringify(draft.content) !== JSON.stringify(saved)
  const [latest, setLatest] = useState<Revision>()
  const [notice, setNotice] = useState<'stale' | 'saved' | 'error' | 'disabled' | 'invalid'>()
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (notice !== 'saved') return
    const timer = setTimeout(() => setNotice(undefined), 3000)
    return () => clearTimeout(timer)
  }, [notice])
  const [busy, setBusy] = useState(false)
  async function request(run: (signal: AbortSignal) => Promise<void>) {
    if (busy) return
    setBusy(true)
    setNotice(undefined)
    try {
      await run(AbortSignal.timeout(15000))
    } catch {
      setNotice('error')
    } finally {
      setBusy(false)
    }
  }
  function failed(status: number) {
    if (status === 401 || status === 403) recheck()
    else setNotice(status === 400 ? 'invalid' : 'error')
  }
  function open(record: Species | undefined, show: (preview?: Review) => void, preview = false) {
    void request(async (signal) => {
      const list = await api.GET('/v1/admin/categories', { signal })
      if (!list.data) return failed(list.response.status)
      setCategories(list.data.categories)
      setCategoryForm(undefined)
      setCreation(undefined)
      if (record) {
        setLanguage(t('en', 'zh') === 'zh' ? 'zh' : 'en')
        const result = await api.GET('/v1/admin/drafts/{id}', {
          params: { path: { id: record.speciesId } },
          signal,
        })
        if (!result.data) return failed(result.response.status)
        const files = await api.GET('/v1/admin/drafts/{id}/assets', {
          params: { path: { id: record.speciesId } },
          signal,
        })
        if (!files.data) return failed(files.response.status)
        let review: Review | undefined
        if (preview) {
          const response = await api.GET('/v1/admin/drafts/{id}/quality', {
            params: { path: { id: record.speciesId } },
            signal,
          })
          if (!response.data) return failed(response.response.status)
          review = response.data
          if (review.version !== result.data.version || review.assets !== files.data.version)
            return setNotice('stale')
        }
        setAssets(files.data)
        setSaved(result.data.content)
        setDraft(result.data)
        setLatest(undefined)
        return show(review)
      }
      show()
    })
  }
  function updateAssets(id: string, change?: Change | Draw, done?: () => void, conflict?: () => void) {
    void request(async (signal) => {
      const params = { path: { id } }
      const path = '/v1/admin/drafts/{id}/assets'
      const response = !change
        ? await api.GET(path, { params, signal })
        : change.action === 'draw'
          ? await api.POST('/v1/admin/drafts/{id}/draw', {
              params,
              signal,
              body: { version: change.version, requestId: change.requestId },
            })
          : await api.POST(path, { params, signal, body: change })
      const { data, error } = response
      if (data) {
        setAssets(data)
        if (change && change.action !== 'draw') setNotice('saved')
        done?.()
      } else if (error && 'history' in error) {
        setAssets(error)
        if (error.status === 'conflict') conflict?.()
      } else failed(response.response.status)
    })
  }
  function review(id: string, receive: (result: Review) => void, body?: Decision) {
    void request(async (signal) => {
      const path = '/v1/admin/drafts/{id}/quality'
      const params = { path: { id } }
      const { data, response } = body
        ? await api.POST(path, { signal, params, body })
        : await api.GET(path, { signal, params })
      if (
        response.status === 409 ||
        (data && (data.version !== draft?.version || data.assets !== assets?.version))
      )
        return setNotice('stale')
      if (!data) return failed(response.status)
      receive(data)
    })
  }
  function suggestions(id: string, receive: (state: Generation) => void, body?: Generate) {
    if (!draft) return
    void request(async (signal) => {
      const params = { path: { id } }
      const path = '/v1/admin/drafts/{id}/generate'
      const { data, error, response } = body
        ? await api.POST(path, { params, signal, body })
        : await api.GET(path, { params, signal })
      const state = data ?? (error && 'draft' in error ? error : undefined)
      if (!state) return failed(response.status)
      const current = { ...state.draft, ovr: null }
      if (current.version !== draft.version) {
        if (
          body &&
          state.receipt?.id === state.job?.id &&
          current.version === body.version + 1 &&
          state.job?.version === current.version
        ) {
          setSaved(current.content)
          setDraft({ ...draft, version: current.version })
        } else if (dirty) setLatest(current)
        else {
          setSaved(current.content)
          setDraft(current)
        }
      }
      receive(state)
    })
  }
  function saveDraft(id: string) {
    if (!draft || busy) return
    const { content, version } = draft
    setSaving(true)
    void request(async (signal) => {
      const { data, error, response } = await api.PATCH('/v1/admin/drafts/{id}', {
        params: { path: { id } },
        body: { content, version },
        signal,
      })
      if (data) {
        setSaved(data.content)
        setDraft(data)
        setNotice('saved')
      } else if (error && 'content' in error) {
        if (error.status === 'disabled') {
          setNotice('disabled')
          const list = await api.GET('/v1/admin/categories', { signal })
          if (list.data) setCategories(list.data.categories)
        } else setLatest(error)
      } else failed(response.status)
    }).finally(() => setSaving(false))
  }
  function saveCategory(
    fields: Fields,
    selected: Category | undefined,
    done: (category: Category, status: components['schemas']['CategoryResult']['status']) => void,
  ) {
    void request(async (signal) => {
      const { data, error, response } = selected
        ? await api.PATCH('/v1/admin/categories/{id}', {
            params: { path: { id: selected.id } },
            body: { ...fields, version: selected.version },
            signal,
          })
        : await api.POST('/v1/admin/categories', { body: creation!, signal })
      const result = data ?? (error && 'categories' in error ? error : undefined)
      if (!result) return failed(response.status)
      setCategories(result.categories)
      done(
        result.categories.find((x) => x.id === result.selected)!,
        result.status,
      )
      if (data) setNotice('saved')
    })
  }
  return {
    request,
    failed,
    categories,
    assets,
    updateAssets,
    dirty,
    discardDraft: () => {
      if (draft && saved) setDraft({ ...draft, content: saved })
      setNotice(undefined)
    },
    review,
    categoryForm,
    setCategoryForm,
    creation,
    setCreation,
    language,
    setLanguage,
    draft,
    latest,
    busy,
    open,
    saveDraft,
    saving,
    suggestions,
    saveCategory,
    clear: () => setNotice(undefined),
    change: (content: Content, base = draft!) => {
      if (base !== draft) setSaved(base.content)
      setDraft({ ...base, content })
      setNotice(undefined)
      setLatest(undefined)
    },
    message: notice && (
      <p role={notice === 'saved' ? 'status' : 'alert'}>
        {
          {
            stale: t('Review changed. Reopen the draft.', '资料已更新，请重新打开草稿。'),
            saved: t('Saved', '已保存'),
            error: dirty
              ? t('Save not confirmed. Retry.', '未确认保存成功，请重试。')
              : t('Unable to confirm. Please retry.', '无法确认结果，请重试。'),
            invalid: t('Check the fields and try again.', '请核对输入后重试。'),
            disabled: t(
              'This category is disabled. Select another category.',
              '分类已停用，请选择其他分类。',
            ),
          }[notice]
        }
      </p>
    ),
  }
}
export type Editing = ReturnType<typeof useEditing>
