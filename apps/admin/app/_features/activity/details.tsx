import { missingValue } from '../../_lib/display'
import { ViewRecord } from '../../_ui/list-controls'
import { useState } from 'react'
import { Button } from '../../_ui/base/button'
import { Modal } from '../../_ui/modal'
import css from './activity.module.css'
import type { components } from '@darwindex/contracts/admin'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import { utcStamp } from '../../_lib/stamp'
import { money } from '../budgets'

type Translate = WorkspaceProps['t']
type Item = components['schemas']['ActivityItem']
type Policy = components['schemas']['ActivityPolicy']

export function actions(t: Translate) {
  return {
    original: t('View original', '查看原照'),
    grant: t('Grant scans', '补发次数'),
    disable: t('Disable account', '禁用账号'),
    restore: t('Restore account', '恢复账号'),
    settings: t('Update settings', '修改配置'),
    publish: t('Publish catalog', '发布目录'),
    rollback: t('Roll back catalog', '回滚目录'),
    pause: t('Pause collection', '暂停收集'),
    resume: t('Resume collection', '恢复收集'),
  } satisfies Record<Item['action'], string>
}

function policy(value: Policy, t: Translate) {
  const game = value.settings
  const toggle = (on: boolean) => (on ? t('On', '开') : t('Off', '关'))
  return (
    <>
      {money(value.limitMicros)} · {value.thresholds.join('%, ')}%
      {game && (
        <small>
          {t('Registration', '注册')} {toggle(game.registration)} · {t('Scans', '扫描')}{' '}
          {toggle(game.scanning)} · {t('Daily', '每日次数')} {game.allowance} ·{' '}
          {t('Level step', '升级系数')} {game.levelStep}
          <br />
          {t('XP (common to legendary)', '经验（普通至传说）')}{' '}
          {[
            game.rewards.common,
            game.rewards.uncommon,
            game.rewards.rare,
            game.rewards.epic,
            game.rewards.legendary,
          ].join(' / ')}{' '}
          · {t('First', '首次')} {game.rewards.first}
        </small>
      )}
    </>
  )
}
export function Context({ item, t, expanded }: { item: Item; t: Translate; expanded?: boolean }) {
  const failure: Partial<Record<Item['outcome'], string>> = {
    denied: t('Access denied', '拒绝访问'),
    unauthorized: t('Unauthorized', '无权限'),
    unavailable: t('Unavailable', '不可用'),
    missing: t('Not found', '未找到'),
    not_found: t('Not found', '未找到'),
    blocked: t('Validation blocked', '校验未通过'),
    conflict: t('Conflict', '状态冲突'),
    failed: t('Operation failed', '操作失败'),
  }
  const error = failure[item.outcome]
  const change = () => {
    switch (item.action) {
      case 'original':
        return item.success && t('Photo inspection', '原照核查')
      case 'disable':
        return item.success && t('Access restricted', '已限制登录')
      case 'restore':
        return item.success && t('Access restored', '已恢复登录')
      case 'grant':
        return (
          <>
            {item.before !== null && (
              <>
                {item.id.slice(0, 8)} · {item.before} {t('to', '至')} {item.after} {t('scans', '次')}
              </>
            )}
            {item.reason && <small>{item.reason}</small>}
            {item.success && item.resetAt && (
              <small>
                {t('Expires', '失效')} {utcStamp(item.resetAt)} UTC
              </small>
            )}
          </>
        )
      case 'publish':
        return (
          <>
            v{item.base} · {item.count} {t('species selected', '个物种入选')}
          </>
        )
      case 'rollback':
        return (
          <>
            {t('Original', '原版')} v{item.base} · {t('Target', '目标版')} v{item.target}
          </>
        )
      case 'pause':
      case 'resume':
        return (
          <>
            v{item.base} · {t('Prior revision', '原修订号')} {item.revision}
          </>
        )
      case 'settings':
        return (
          <details open={expanded}>
            <summary>
              {t('Before', '变更前')} {money(item.before.limitMicros)} ·{' '}
              {item.success ? t('After', '变更后') : t('Requested', '申请值')}{' '}
              {money(item.requested.limitMicros)}
            </summary>
            <p>
              {t('Before', '变更前')} · {item.revision}
            </p>
            {policy(item.before, t)}
            <p>
              {item.savedRevision
                ? t('After', '变更后') + ' · ' + item.savedRevision
                : t('Requested, not saved', '申请值，未保存')}
            </p>
            {policy(item.requested, t)}
            {item.emailChanged && (
              <small>{t('Notification address change requested', '申请变更通知邮箱')}</small>
            )}
          </details>
        )
    }
  }
  return (
    <>
      {error && <small>{error}</small>}
      {change()}
    </>
  )
}

export function LogDetails({ item, t }: { item: Item; t: Translate }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <ViewRecord description={item.id} onClick={() => setOpen(true)} label={t('View', '查看')} dialog />
      {open && (
        <Modal
          title={
            actions(t)[item.action] +
            (item.action === 'grant' && item.quantity ? ' · ' + item.quantity : '')
          }
          close={() => setOpen(false)}
        >
          <dl className={css.record}>
            {[
              [t('Result', '结果'), item.success ? t('Success', '成功') : t('Failed', '失败')],
              [t('Time · UTC', '时间 · UTC'), new Date(item.at).toISOString()],
              [t('Log ID', '日志编号'), item.id],
              [t('Administrator ID', '管理员编号'), item.actor],
              [t('Object ID or version', '对象编号或版本'), item.object],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value ?? missingValue}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-2 rounded-lg bg-muted p-4">
            <Context item={item} t={t} expanded />
          </div>
          <Button variant="outline" data-cancel onClick={() => setOpen(false)}>
            {t('Close', '关闭')}
          </Button>
        </Modal>
      )}
    </>
  )
}
