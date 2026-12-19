import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { stamp } from '../../_lib/stamp'
import { Access } from './access'
import { Grant } from './grant'
import { Timeline, outcome } from './timeline'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
import ui from '../../_ui/workspace.module.css'
import css from './players.module.css'

type Player = components['schemas']['AdminPlayer']
type Scan = Player['items'][number]
type Translate = WorkspaceProps['t']
type Props = { inspect: (id: string) => void; t: Translate; data: Player; paging: React.ReactNode }
export function Person({ player: p }: { player: Pick<Player, 'id' | 'nickname' | 'email'> }) {
  return (
    <div className={css.person}>
      <span aria-hidden>{Array.from(p.nickname)[0]}</span>
      <div>
        <b>{p.nickname}</b>
        <small>
          <span title={p.id}>{p.id.slice(0, 8)}</span> · {p.email}
        </small>
      </div>
    </div>
  )
}
export function Account({
  inspect,
  t,
  data: p,
  dex,
  paging,
  grant,
}: Props & {
  dex: () => void
  grant: Omit<React.ComponentProps<typeof Grant>, 'player' | 't' | 'person'>
}) {
  const [scan, setScan] = useState<Scan>()
  const b = p.balance
  const actions = { ...grant, t, player: p, person: <Person player={p} /> }
  return (
    <>
      <div className="row">
        <div className={css.identity}>
          <h1>{p.nickname}</h1>
          {p.id} · {p.email}
        </div>
        <div className="row">
          {!p.disabled && <Access {...actions} />}
          <button className={ui.secondary} onClick={dex}>
            {t('View Dex', '查看图鉴')}
          </button>
          {p.disabled ? <Access {...actions} /> : <Grant {...actions} />}
        </div>
      </div>
      <div className={css.metrics}>
        <section>
          {t('Species', '物种')}
          <strong>{p.species}</strong>
          <small>
            {p.cards}
            {t(' individual cards', ' 张有效卡')}
          </small>
        </section>
        <section>
          {t('Lifetime XP', '累计经验')}
          <strong>{p.xp}</strong>
          <small>
            {t('LV. ', '等级 ')}
            {p.level} · {p.progress}/{p.level * 100} XP
          </small>
        </section>
        <section>
          {t('Current streak', '连续探索')}
          <strong>
            {p.streak}
            {t(p.streak === 1 ? ' day' : ' days', ' 天')}
          </strong>
          <small>
            {t('Best ', '最长 ')}
            {p.longest}
            {t(p.longest === 1 ? ' day' : ' days', ' 天')}
          </small>
        </section>
        <section>
          {t('Scans available', '剩余次数')}
          <strong>{b.remaining}</strong>
          <small>
            {b.dailyRemaining}
            {t(' daily + ', ' 每日 + ')}
            {b.extraRemaining}
            {t(' extra', ' 额外')}
          </small>
        </section>
      </div>
      <div className={css.split}>
        <section>
          <h2>{t('Account', '账号')}</h2>
          <Person player={p} />
          <div className={ui.lines}>
            <div>
              {t('Access', '账号状态')}
              <b>
                <span className={p.disabled ? css.disabled : css.active}>
                  {p.disabled ? t('Disabled', '已停用') : t('Active', '正常')}
                </span>
              </b>
            </div>
            <div>
              {t('Registered', '注册时间')}
              <b>{stamp(p.joinedAt, true)} UTC</b>
            </div>
            <div>
              {t('Last sign-in', '最近登录')}
              <b>{p.lastLoginAt ? stamp(p.lastLoginAt, true) + ' UTC' : '-'}</b>
            </div>
            <div>
              {t('Game day', '游戏日时区')}
              <b>{p.timeZone}</b>
            </div>
            <div>
              {t('Daily reset', '每日重置')}
              <b>{new Date(b.resetAt).toISOString().slice(11, 16)} UTC</b>
            </div>
          </div>
        </section>
        <section>
          <h2>{t("Today's balance", '今日余额')}</h2>
          <div className={ui.lines}>
            <div>
              {t('Daily allowance', '每日额度')}
              <b>{b.allowance}</b>
            </div>
            <div>
              {t('Scans used', '已使用')}
              <b>{b.used}</b>
            </div>
            <div>
              {t('Returned', '已返还')}
              <b>{p.returned}</b>
            </div>
            <div>
              {t('Admin grants', '管理补发')}
              <b>{p.grants}</b>
            </div>
          </div>
          <div className="note">
            {t(
              "Temporary grants expire at the player's next daily reset.",
              '补发次数在玩家下次每日重置时失效。',
            )}
          </div>
        </section>
      </div>
      <section className={css.list}>
        <div className={css.scroll}>
          <table>
            <thead>
              <tr>
                <th>{t('Scan ID', '扫描编号')}</th>
                <th>{t('Received · UTC', '接收 · UTC')}</th>
                <th>{t('Species', '物种')}</th>
                <th>{t('Collection', '收藏')}</th>
                <th>XP</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {p.items.map((row) => (
                <tr key={row.scanId}>
                  <td title={row.scanId}>{row.scanId.slice(0, 8)}</td>
                  <td>{stamp(row.receivedAt)}</td>
                  <td>{row.name ? t(row.name.en, row.name.zh) : '-'}</td>
                  <td>{outcome(t, row.outcome)}</td>
                  <td>+{row.xp}</td>
                  <td>
                    <button onClick={() => setScan(row)}>{t('View scan', '查看扫描')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {paging}
      </section>
      {scan && (
        <div className={css.source}>
          <Timeline inspect={inspect} t={t} item={scan} close={() => setScan(undefined)} />
        </div>
      )}
    </>
  )
}
