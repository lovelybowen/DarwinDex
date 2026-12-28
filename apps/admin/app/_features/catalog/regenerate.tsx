import { useState } from 'react'
import { api } from '../auth'
import { Modal, primary, type Editing, type Generate, type Content } from './editing'
import type { Translate } from './identity'
import css from './catalog.module.css'
import s from './library.module.css'

export function Regenerate({
  id,
  t,
  editing,
  module,
  index,
}: {
  id: string
  t: Translate
  editing: Editing
  module: Exclude<Generate['module'], 'all'>
  index?: number
}) {
  const [show, ask] = useState(false)
  const [notice, say] = useState('')
  const [next, propose] = useState<{ version: number; content: Content }>()
  const [request, start] = useState<Generate>()
  const { version, content } = editing.draft!
  function generate() {
    const command = request ?? { module, version, requestId: crypto.randomUUID() }
    start(command)
    editing.suggestions(
      id,
      (state) => {
        const job = state.job
        if (
          state.status !== 'ok' ||
          !job ||
          job.id !== state.receipt?.id ||
          job.version !== state.draft.version ||
          job.failed.includes(module) ||
          job.status !== 'complete'
        ) {
          say(
            state.status === 'budget'
              ? t('Budget exhausted', '预算不足')
              : t('Check the source or reload this draft.', '请核对出处或重新打开草稿。'),
          )
          return
        }
        const { facts, clues, scores, guide } = job.suggestions
        const patch: Partial<Content> = {}
        if (module === 'guide' && guide) Object.assign(patch, guide)
        if (module === 'scores' && scores)
          Object.assign(patch, { stats: scores.stats, rarity: scores.rarity })
        if (module === 'facts' || module === 'clues') {
          const values = module === 'facts' ? facts : clues
          if (values)
            patch[module] =
              index === undefined
                ? values
                : content[module].map((v, i) => (i === index ? (values[i] ?? v) : v))
        }
        const updated = { ...content, ...patch }
        if (JSON.stringify(updated) === JSON.stringify(content))
          say(t('No changes', '生成结果与当前内容相同'))
        else propose({ version: job.version, content: updated })
      },
      command,
    )
  }
  function apply() {
    if (!next) return
    void editing.request(async (signal) => {
      const result = await api.PATCH('/v1/admin/drafts/{id}', {
        params: { path: { id } },
        body: next,
        signal,
      })
      if (!result.data) {
        say(t('Draft changed. Reload before applying.', '无法覆盖，请重新核对最新草稿。'))
        return
      }
      window.location.reload()
    })
  }
  const close = () => {
    if (!editing.busy) {
      ask(false)
      propose(undefined)
      say('')
      start(undefined)
    }
  }
  const value = next?.content
  return (
    <>
      <button
        type="button"
        className={css.secondary}
        disabled={editing.busy || editing.dirty || !!editing.latest}
        onClick={() => ask(true)}
      >
        {index === undefined ? t('Regenerate', '重新生成') : t('Rewrite', '重写')}
      </button>
      {show && (
        <Modal close={close} title={t('Regenerate', '重新生成')}>
          <div className={css.stack}>
            {!value ? (
              <p>
                {t(
                  'Generate a candidate for this section. Current edits are kept until confirmed.',
                  '仅生成本模块的候选内容，确认替换前保留现有修改。',
                )}
              </p>
            ) : (
              <>
                {module === 'scores' ? (
                  <p>
                    {value.rarity} · {value.stats.join(' / ')}
                  </p>
                ) : (
                  (module === 'guide' ? [value.introduction, value.trait] : value[module]).map((x, i) =>
                    index === undefined || index === i ? (
                      <p key={i}>
                        {x.zh}
                        <br />
                        {x.en}
                      </p>
                    ) : null,
                  )
                )}
              </>
            )}
            {editing.message}
            {notice && <p role="status">{notice}</p>}
            <div className={s.controls}>
              <button
                type="button"
                className={css.secondary}
                disabled={editing.busy}
                data-cancel
                onClick={close}
              >
                {t('Cancel', '取消')}
              </button>
              {!notice && (
                <button
                  type="button"
                  className={primary}
                  disabled={editing.busy}
                  onClick={next ? apply : generate}
                >
                  {next
                    ? t('Replace this content', '确认替换')
                    : request
                      ? t('Check request', '核对原请求')
                      : t('Generate', '生成')}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
