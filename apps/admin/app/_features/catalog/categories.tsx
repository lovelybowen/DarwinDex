import { Badge } from '../../_ui/base/badge'
import { NativeSelect } from '../../_ui/base/native-select'
import { NoResults, Pending } from '../../_ui/read-state'
import { PageTitle } from '../../_ui/page-title'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Button } from '../../_ui/base/button'
import { Input } from '../../_ui/base/input'
import { ListPager } from '../../_ui/list-pager'
import { Plus, Search, RotateCcw, Pencil } from 'lucide-react'
import { speciesMenus } from '../../_lib/sections'
import { useLeaveGuard } from '../../_lib/leave-guard'
import { useState } from 'react'
import type { Translate } from './identity'
import { Modal, type Category, type Fields, type Editing } from './editing'
import css from './catalog.module.css'

import { useListPage } from './use-list-page'
import ui from './species.module.css'

const icons = {
  paw: 'M2 5h3v4H2zM6 2h3v5H6zM11 2h3v5h-3zM15 5h3v4h-3zM7 9h6v2h2v2h2v4h-5v-1H8v1H3v-4h2v-2h2z',
  fish: 'M1 6h2v2h2V6h2V4h7v2h3v2h2v4h-2v2h-3v2H7v-2H5v-2H3v2H1zM13 8v2h2V8z',
  bird: 'M1 5h4v2h5V4h2V2h4v3h3v2h-3v5h-2v2h-3v3H9v-3H6v-2H4v-2H1zM12 5v2h2V5z',
  turtle: 'M1 9h2V7h2V5h7v2h2v2h1V6h4v5h-3v2h-3v3h-3v-3H7v3H4v-3H1z',
}
function Icon({ icon }: { icon: Fields['icon'] }) {
  return (
    <svg width="28" height="28" viewBox="0 0 20 20" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d={icons[icon]} />
    </svg>
  )
}
function fields({ en, zh, icon, enabled, position }: Fields) {
  return { en, zh, icon, enabled, position }
}

type CategoryProps = {
  t: Translate
  editing: Editing
  review: (term: string) => void
}

export function Categories(props: CategoryProps & { ready: boolean; load: () => void }) {
  const { editing, t, ready, load } = props
  if (ready) return <CategoryEditor {...props} />
  return (
    <>
      {editing.busy ? (
        <Pending>{t('Please wait…', '请稍候…')}</Pending>
      ) : (
        <div>
          {editing.message}
          <Button variant="outline" onClick={load}>
            {t('Retry', '重试')}
          </Button>
        </div>
      )}
    </>
  )
}

function CategoryEditor({ t, editing, review }: CategoryProps) {
  const { categories, busy, message, saveCategory, clear } = editing
  const { categoryForm, setCategoryForm, creation: create, setCreation: setCreate } = editing
  const selected = categoryForm?.selected
  const [status, setStatus] = useState('all')
  const filtered = categories.filter((c) => status === 'all' || (status === 'enabled') === c.enabled)
  const { rows, query, search, pager } = useListPage(filtered, (c) => [c.en, c.zh], 10)
  const [reviewing, setReviewing] = useState(false)
  const [blocked, setBlocked] = useState<Category>()
  const [stale, setStale] = useState<Category>()

  const dirty = create
    ? !!(
        create.en ||
        create.zh ||
        create.position !== categories.length + 1 ||
        !create.enabled ||
        create.icon !== 'paw'
      )
    : !!categoryForm &&
      JSON.stringify(fields(categoryForm.fields)) !== JSON.stringify(fields(categoryForm.selected))
  const canDiscard = useLeaveGuard(dirty, t)
  function choose(c: Category) {
    setCategoryForm({ selected: c, fields: fields(c) })
    setStale(undefined)
    clear()
  }
  function cancel() {
    if (!busy && canDiscard()) {
      setCreate(undefined)
      setCategoryForm(undefined)
      setStale(undefined)
      clear()
    }
  }
  function change(next: Partial<Fields>) {
    clear()
    if (create) setCreate({ ...create, ...next })
    else if (categoryForm)
      setCategoryForm({ ...categoryForm, fields: { ...categoryForm.fields, ...next } })
  }
  const labels = {
    paw: t('Paw', '脚印'),
    fish: t('Fish', '鱼'),
    bird: t('Bird', '鸟'),
    turtle: t('Turtle', '龟'),
  }
  function edit(current: Fields) {
    const creating = !!create
    const changed = creating || dirty
    const invalid =
      !current.en.trim() ||
      !current.zh.trim() ||
      !Number.isInteger(current.position) ||
      current.position < 1 ||
      current.position > 9999
    return (
      <form
        className={css.stack}
        onSubmit={(e) => {
          e.preventDefault()
          if (!changed || invalid) return
          saveCategory(current, selected, (item, status) => {
            if (status === 'in_use') {
              setBlocked(item)
              if (selected) setCategoryForm({ selected, fields: { ...current, enabled: true } })
            } else if (status === 'stale') {
              setStale(item)
            } else {
              setCreate(undefined)
              setCategoryForm(undefined)
              if (creating) {
                search('')
                setStatus('all')
              }
            }
          })
        }}
      >
        <fieldset disabled={busy} className={css.stack}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              {t('English name', '名称（English）')}
              <Input
                required
                maxLength={80}
                placeholder={creating ? t('Category name', '分类名称') : undefined}
                value={current.en}
                onChange={(e) => change({ en: e.target.value })}
              />
            </label>
            <label>
              {t('Simplified Chinese name', '简体中文名称')}
              <Input
                required
                maxLength={80}
                placeholder={creating ? t('Translated name', '中文名称') : undefined}
                value={current.zh}
                onChange={(e) => change({ zh: e.target.value })}
              />
            </label>
          </div>
          <div className={css.categorySettings}>
            <label>
              {t('Display order', '显示排序')}
              <Input
                type="number"
                required
                min={1}
                max={9999}
                value={current.position || ''}
                onChange={(e) => change({ position: Number(e.target.value) })}
              />
            </label>
            <label className={css.plainToggle}>
              <input
                type="checkbox"
                checked={current.enabled}
                onChange={(e) => change({ enabled: e.target.checked })}
              />
              {t('Enabled', '启用')}
            </label>
          </div>
          <div className={css.actions}>
            {t('Icon', '图标')}
            {(Object.keys(icons) as Fields['icon'][]).map((icon) => (
              <Button
                variant={current.icon === icon ? 'default' : 'outline'}
                size="icon-lg"
                key={icon}
                type="button"
                aria-label={labels[icon]}
                title={labels[icon]}
                aria-pressed={current.icon === icon}
                onClick={() => change({ icon })}
              >
                <Icon icon={icon} />
              </Button>
            ))}
          </div>
          {message}
          {stale && (
            <div role="alert">
              {t(
                'Category changed. Reload to review the latest settings.',
                '分类已更新，请重新加载查看最新设置。',
              )}
              <button
                type="button"
                onClick={() => {
                  if (!canDiscard()) return
                  setCreate(undefined)
                  choose(stale)
                }}
              >
                {t('Reload', '重新加载')}
              </button>
            </div>
          )}
          <div className={css.actions}>
            <Button data-cancel type="button" variant="outline" onClick={cancel}>
              {creating ? t('Cancel', '取消') : t('Close', '关闭')}
            </Button>
            <Button
              disabled={!changed || invalid}
              title={
                invalid
                  ? t(
                      'Enter both names and an order from 1 to 9999.',
                      '请填写中英文名称和 1 到 9999 的整数排序。',
                    )
                  : !changed
                    ? t('No changes', '尚无修改')
                    : undefined
              }
              type="submit"
            >
              {creating ? t('Create category', '创建分类') : t('Save changes', '保存修改')}
            </Button>
          </div>
        </fieldset>
      </form>
    )
  }
  return (
    <div className={`${ui.workflow} ${ui.editor}`}>
      <PageTitle title={t(speciesMenus[1].en, speciesMenus[1].zh)} />
      {!categoryForm && !create && message}
      <section className={`${css.list} ${css.categoryList}`}>
        <form className={css.search} onSubmit={(e) => e.preventDefault()}>
          <div className={css.searchBox}>
            <Search aria-hidden size={16} />
            <Input
              type="search"
              aria-label={t('Find a category', '查找分类')}
              placeholder={t('Search by Chinese or English name', '搜索中文名或英文名')}
              value={query}
              disabled={busy}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <NativeSelect
            disabled={busy}
            aria-label={t('Status', '状态')}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              search(query)
            }}
          >
            <option value="all">{t('All statuses', '全部状态')}</option>
            <option value="enabled">{t('Active', '启用')}</option>
            <option value="disabled">{t('Disabled', '已停用')}</option>
          </NativeSelect>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || (!query && status === 'all')}
            aria-label={t('Reset filters', '重置筛选')}
            title={t('Reset filters', '重置筛选')}
            onClick={() => {
              setStatus('all')
              search('')
            }}
          >
            <RotateCcw />
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              clear()
              setStale(undefined)
              setCreate({
                requestId: crypto.randomUUID(),
                en: '',
                zh: '',
                icon: 'paw',
                enabled: true,
                position: categories.length + 1,
              })
            }}
          >
            <Plus data-icon="inline-start" />
            {t('New category', '新建分类')}
          </Button>
        </form>
        <Table
          containerClassName={css.scroll}
          className={css.categories + ' ' + css.categoryTable}
          aria-label={t('Categories', '分类管理')}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('Order', '排序')}</TableHead>
              <TableHead>{t('Chinese name', '中文名')}</TableHead>
              <TableHead>{t('English name', '英文名')}</TableHead>
              <TableHead>{t('Published species', '已发布物种')}</TableHead>
              <TableHead>{t('Status', '状态')}</TableHead>
              <TableHead>{t('Actions', '操作')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell data-label={t('Order', '排序')}>{c.position}</TableCell>
                <TableCell>
                  <div className={css.categoryName}>
                    <Icon icon={c.icon} />
                    {c.zh}
                  </div>
                </TableCell>
                <TableCell>{c.en}</TableCell>
                <TableCell data-label={t('Published species', '已发布物种')}>
                  {c.species.length}
                </TableCell>
                <TableCell>
                  <Badge variant={c.enabled ? 'success' : 'secondary'}>
                    {c.enabled ? t('Active', '启用') : t('Disabled', '已停用')}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Button size="sm" variant="link" disabled={busy} onClick={() => choose(c)}>
                    <Pencil aria-hidden />
                    {t('Edit', '编辑')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!rows.length && (
          <NoResults>
            {categories.length
              ? t('No matching categories.', '没有匹配的分类。')
              : t('No categories yet.', '暂无分类。')}
          </NoResults>
        )}
        <ListPager
          {...pager}
          t={t}
          className={ui.paging}
          previous={busy ? undefined : pager.previous}
          next={busy ? undefined : pager.next}
        />
      </section>

      {!blocked && (create || categoryForm) && (
        <Modal
          close={cancel}
          title={create ? t('New category', '新建分类') : t('Edit category', '编辑分类')}
        >
          {edit(create ?? categoryForm!.fields)}
        </Modal>
      )}
      {blocked && reviewing && (
        <Modal close={() => setReviewing(false)} title={t('Published species', '已发布物种')}>
          <div className={css.references}>
            {blocked.species.map((name, i) => (
              <button
                key={i}
                onClick={() => {
                  if (canDiscard()) review(name)
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <Button data-cancel variant="outline" onClick={() => setReviewing(false)}>
            {t('Back', '返回')}
          </Button>
        </Modal>
      )}
      {blocked && !reviewing && (
        <Modal
          title={t('Cannot disable ', '无法停用') + t(blocked.en, blocked.zh)}
          close={() => setBlocked(undefined)}
        >
          <div className="row">
            {t('Published species', '已发布物种')}
            <b>{blocked.species.length}</b>
          </div>
          <div className="note warn">
            {t(
              'Move all published species to another active category first. This category stays enabled.',
              '请先将已发布物种转到其他启用分类。当前分类保持启用。',
            )}
          </div>
          <div className={css.references}>
            {blocked.species.slice(0, 2).join(' · ')}
            {blocked.species.length > 2 &&
              ' · ' + (blocked.species.length - 2) + t(' others', ' 个其他物种')}
          </div>
          <div className={css.actions}>
            <Button data-cancel variant="outline" onClick={() => setBlocked(undefined)}>
              {t('Keep enabled', '保持启用')}
            </Button>
            <Button onClick={() => setReviewing(true)}>{t('Review species', '查看物种')}</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
