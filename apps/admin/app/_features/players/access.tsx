import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import action from '@darwindex/ui/action.module.css'
import { api } from '../auth'
import { Modal } from '../../_ui/modal'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'

export function Access({
  player: p,
  t,
  operator,
  recheck,
  reload,
  person,
}: Pick<WorkspaceProps, 't' | 'recheck'> & {
  player: components['schemas']['AdminPlayer']
  operator: string
  reload: () => void
  person: React.ReactNode
}) {
  const [phase, set] = useState<'closed' | 'review' | 'busy' | 'unknown'>('closed')
  const restore = p.disabled
  const label = restore ? t('Restore account', '恢复账号') : t('Disable account', '停用账号')
  const primary = 'primary ' + action.primary
  const busy = phase === 'busy'
  function close() {
    if (phase === 'unknown') reload()
    else if (!busy) set('closed')
  }
  async function confirm() {
    set('busy')
    try {
      const reply = await api.POST(
        restore ? '/v1/admin/players/{id}/restore' : '/v1/admin/players/{id}/disable',
        {
          params: { path: { id: p.id } },
          body: { operator, accessVersion: p.accessVersion },
          signal: AbortSignal.timeout(10000),
        },
      )
      if ([401, 403].includes(reply.response.status)) return recheck()
      if (reply.data || reply.response.status === 404) return reload()
      set('unknown')
    } catch {
      set('unknown')
    }
  }
  const name = p.nickname
  return (
    <div className={css.source + ' ' + css.grant + ' ' + css.access}>
      <button
        className={restore ? primary : ui.secondary + ' ' + css.disable}
        onClick={() => set('review')}
      >
        {label}
      </button>
      {phase === 'unknown' ? (
        <Modal key="unknown" title={t('Review account access', '核对账号状态')} close={close}>
          <p role="alert">
            {t(
              'Change not confirmed. Refresh the account before trying again.',
              '未确认操作结果，请更新账号并核对状态后再操作。',
            )}
          </p>
          <button className={ui.secondary} data-cancel onClick={close}>
            {t('Refresh account', '更新账号')}
          </button>
        </Modal>
      ) : (
        phase !== 'closed' && (
          <Modal
            title={
              restore
                ? t('Restore ' + name + '’s account?', '恢复' + name + '的账号？')
                : t('Disable ' + name + '’s account?', '停用' + name + '的账号？')
            }
            close={close}
          >
            {restore ? (
              <div>
                {name} · <span title={p.id}>{p.id.slice(0, 8)}</span> · {p.email}
              </div>
            ) : (
              person
            )}
            <div className={restore ? 'note' : 'note warn'}>
              {restore
                ? t(
                    name +
                      ' can sign in again immediately. Previous sessions stay signed out. A new sign-in loads the synced collection, level and XP.',
                    name + ' 现在可以登录。每台设备都需重新登录，才能查看同步的收藏、等级和经验。',
                  )
                : t(
                    'Player sessions end now. ' +
                      name +
                      ' cannot sign in or start new scans. Accepted scans continue. Pending cards still auto-save at the original deadline. Cards and XP are kept.',
                    '所有设备现在退出玩家账号。' +
                      name +
                      ' 将无法登录或开始新扫描。已接收的扫描继续处理，待收藏卡仍在原期限自动入鉴。收藏和经验保留。',
                  )}
            </div>
            <div className={css.grantActions}>
              <button data-cancel disabled={busy} onClick={close}>
                {t('Cancel', '取消')}
              </button>
              <button
                className={restore ? primary : primary + ' ' + css.danger}
                disabled={busy}
                onClick={confirm}
              >
                {busy ? t('Please wait…', '请稍候…') : label}
              </button>
            </div>
          </Modal>
        )
      )}
    </div>
  )
}
