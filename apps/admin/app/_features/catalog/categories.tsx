import { useState } from 'react'
import type { Translate } from './identity'
import { Modal, primary, type Category, type Fields, type Editing } from './editing'
import css from './catalog.module.css'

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

export function Categories({
  t,
  editing,
  back,
  review,
}: {
  t: Translate
  editing: Editing
  back: () => void
  review: (term: string) => void
}) {
  const { categories, busy, message, saveCategory, clear } = editing
  const { categoryForm, setCategoryForm, creation: create, setCreation: setCreate } = editing
  const selected = categoryForm?.selected ?? categories[0]!
  const form = categoryForm?.fields ?? fields(selected)
  function setForm(next: Fields) {
    setCategoryForm({ selected, fields: next })
  }
  const [replace, setReplace] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [blocked, setBlocked] = useState<Category>()
  const [stale, setStale] = useState<Category>()

  function choose(c: Category) {
    setCategoryForm({ selected: c, fields: fields(c) })
    setReplace(false)
    setStale(undefined)
    clear()
  }
  function cancel() {
    if (!busy) {
      setCreate(undefined)
      clear()
    }
  }
  function change(next: Partial<Fields>) {
    clear()
    if (create) setCreate({ ...create, ...next })
    else setForm({ ...form, ...next })
  }
  const labels = {
    paw: t('Paw', '脚印'),
    fish: t('Fish', '鱼'),
    bird: t('Bird', '鸟'),
    turtle: 'Turtle',
  }
  function edit(current: Fields, creating = false) {
    return (
      <form
        className={css.stack}
        onSubmit={(e) => {
          e.preventDefault()
          saveCategory(current, create ? undefined : selected, (item, status) => {
            if (status === 'in_use') {
              setBlocked(item)
              setForm({ ...form, enabled: true })
            } else if (status === 'stale') {
              setStale(item)
            } else {
              setCreate(undefined)
              choose(item)
            }
          })
        }}
      >
        <fieldset disabled={busy || (!!create && !creating)} className={css.stack}>
          <label>
            {t('English name', '名称（English）')}
            <input
              required
              maxLength={80}
              placeholder={creating ? t('Category name', '分类名称') : undefined}
              value={current.en}
              onChange={(e) => change({ en: e.target.value })}
            />
          </label>
          <label>
            {t('Simplified Chinese name', '简体中文名称')}
            <input
              required
              maxLength={80}
              placeholder={creating ? t('Translated name', '中文名称') : undefined}
              value={current.zh}
              onChange={(e) => change({ zh: e.target.value })}
            />
          </label>
          {(replace || creating) && (
            <div className={css.actions}>
              {t('Icon', '图标')}
              {(Object.keys(icons) as Fields['icon'][]).map((icon) => (
                <button
                  key={icon}
                  type="button"
                  className={css.choice}
                  aria-label={labels[icon]}
                  aria-pressed={current.icon === icon}
                  onClick={() => change({ icon })}
                >
                  <Icon icon={icon} />
                </button>
              ))}
            </div>
          )}
          <label>
            {t('Display order', '显示排序')}
            <input
              type="number"
              required
              min={1}
              max={9999}
              value={current.position || ''}
              onChange={(e) => change({ position: Number(e.target.value) })}
            />
          </label>
          <label className={creating ? css.plainToggle : css.toggle}>
            <input
              type="checkbox"
              checked={current.enabled}
              onChange={(e) => change({ enabled: e.target.checked })}
            />
            {t('Enabled', '启用')}
          </label>
          {!creating && !replace && (
            <button className={css.secondary} type="button" onClick={() => setReplace(true)}>
              {t('Replace icon', '更换图标')}
            </button>
          )}
          {(!create || creating) && message}
          {stale && (!create || creating) && (
            <div role="alert">
              {t(
                'Category changed. Reload to review the latest settings.',
                '分类已更新，请重新加载查看最新设置。',
              )}
              <button
                type="button"
                onClick={() => {
                  setCreate(undefined)
                  choose(stale)
                }}
              >
                {t('Reload', '重新加载')}
              </button>
            </div>
          )}
          <div className={css.actions}>
            <button
              data-cancel
              type="button"
              className={css.secondary}
              onClick={() => (create ? cancel() : choose(selected))}
            >
              {t('Cancel', '取消')}
            </button>
            <button className={primary}>{t('Save category', '保存分类')}</button>
          </div>
        </fieldset>
      </form>
    )
  }
  return (
    <>
      <div className="row">
        <div>
          <h1>{t('Categories', '分类')}</h1>
          <p>
            {t(
              'Player categories control the Dex filters. Scientific taxonomy is maintained separately.',
              '玩家分类用于图鉴筛选。物种分类出处单独管理。',
            )}
          </p>
        </div>
        <button
          className={primary}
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
          {t('New category', '新建分类')}
        </button>
      </div>
      <div className={css.path}>
        <button disabled={busy} onClick={back}>
          {t('Catalog', '图鉴')}
        </button>
        <b>{t('Categories', '分类')}</b>
      </div>
      <div className={css.split}>
        <section className={css.list}>
          <div className={css.scroll}>
            <table className={css.categories}>
              <thead>
                <tr>
                  <th>{t('Order', '排序')}</th>
                  <th>{t('Category', '分类')}</th>
                  <th>{t('Published species', '已发布物种')}</th>
                  <th>{t('Status', '状态')}</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>{c.position}</td>
                    <td>
                      <button disabled={busy} onClick={() => choose(c)}>
                        {t(c.en, c.zh)}
                      </button>
                    </td>
                    <td>{c.species.length}</td>
                    <td>
                      <span className={c.enabled ? css.published : css.draft}>
                        {c.enabled ? t('Active', '启用') : t('Disabled', '已停用')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer>
            {t('Categories', '分类')} · {categories.length}
          </footer>
        </section>
        <section>
          <h2>{t('Edit category', '编辑分类')}</h2>
          <div className={css.actions}>
            <Icon icon={form.icon} />
            <div>
              {t(selected.en, selected.zh)}
              <small>
                {t('Selected category', '当前分类')} · {selected.position}
              </small>
            </div>
          </div>
          {edit(form)}
        </section>
      </div>
      {create && (
        <Modal close={cancel} title={t('New category', '新建分类')}>
          {edit(create, true)}
        </Modal>
      )}
      {blocked && reviewing && (
        <Modal close={() => setReviewing(false)} title={t('Published species', '已发布物种')}>
          <div className={css.references}>
            {blocked.species.map((name, i) => (
              <button key={i} onClick={() => review(name)}>
                {name}
              </button>
            ))}
          </div>
          <button data-cancel className={css.secondary} onClick={() => setReviewing(false)}>
            {t('Back', '返回')}
          </button>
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
            <button data-cancel className={css.secondary} onClick={() => setBlocked(undefined)}>
              {t('Keep enabled', '保持启用')}
            </button>
            <button className={primary} onClick={() => setReviewing(true)}>
              {t('Review species', '查看物种')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
