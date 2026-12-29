import { NoResults } from '../../_ui/read-state'
import { Badge } from '../../_ui/base/badge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../_ui/base/table'
import { Button } from '../../_ui/base/button'
import { ArrowLeft, ScanLine } from 'lucide-react'
import { useState } from 'react'
import type { components } from '@darwindex/contracts/admin'
import { stamp } from '../../_lib/stamp'
import { Access } from './access'
import { Grant } from './grant'
import { Timeline, outcome } from './timeline'
import type { WorkspaceProps } from '../../_ui/workspace-nav'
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
      <div className={css.profileHeader}>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Back to users', '返回用户列表')}
          onClick={grant.back}
        >
          <ArrowLeft />
        </Button>
        <div className={css.avatar}>{Array.from(p.nickname)[0]}</div>
        <div className="min-w-0 flex-1">
          <div className={css.name}>
            <h1>{p.nickname}</h1>
            <Badge variant={p.disabled ? 'destructive' : 'success'}>
              {p.disabled ? t('Disabled', '已停用') : t('Active', '正常')}
            </Badge>
          </div>
          <small>
            {p.email} · {p.id}
          </small>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!p.disabled && <Access {...actions} />}
          <Button variant="outline" onClick={dex}>
            {t('View Dex', '查看图鉴')}
          </Button>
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
            {p.level} · {p.progress}/{p.nextLevelXp} XP
          </small>
        </section>
        <section>
          {t('Streak', '连续探索')}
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
      <div className={css.recordLayout}>
        <div className={css.summary}>
          <section>
            <h2>{t('Account', '账号')}</h2>
            <dl>
              <div>
                <dt>{t('Registered', '注册时间')}</dt>
                <dd>{stamp(p.joinedAt, true)} UTC</dd>
              </div>
              <div>
                <dt>{t('Last sign-in', '最近登录')}</dt>
                <dd>{p.lastLoginAt ? stamp(p.lastLoginAt, true) + ' UTC' : '-'}</dd>
              </div>
              <div>
                <dt>{t('Game day', '游戏日时区')}</dt>
                <dd>{p.timeZone}</dd>
              </div>
              <div>
                <dt>{t('Daily reset', '每日重置')}</dt>
                <dd>{new Date(b.resetAt).toISOString().slice(11, 16)} UTC</dd>
              </div>
            </dl>
          </section>
          <section>
            <h2>{t("Today's balance", '今日余额')}</h2>
            <dl className={css.balance}>
              <div>
                <dt>{t('Daily allowance', '每日额度')}</dt>
                <dd>{b.allowance}</dd>
              </div>
              <div>
                <dt>{t('Scans used', '已使用')}</dt>
                <dd>{b.used}</dd>
              </div>
              <div>
                <dt>{t('Returned', '已返还')}</dt>
                <dd>{p.returned}</dd>
              </div>
              <div>
                <dt>{t('Admin grants', '管理补发')}</dt>
                <dd>{p.grants}</dd>
              </div>
            </dl>
          </section>
        </div>
        <section className={css.list + ' ' + css.scanList}>
          <h2 className="flex items-center gap-2 px-5 py-4">
            <ScanLine size={18} />
            {t('Scans', '扫描')}
          </h2>
          <Table containerClassName={css.scroll}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Scan ID', '扫描编号')}</TableHead>
                <TableHead>{t('Received · UTC', '接收 · UTC')}</TableHead>
                <TableHead>{t('Species', '物种')}</TableHead>
                <TableHead>{t('Collection', '收藏')}</TableHead>
                <TableHead>XP</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.map((row) => (
                <TableRow key={row.scanId}>
                  <TableCell title={row.scanId}>{row.scanId.slice(0, 8)}</TableCell>
                  <TableCell>{stamp(row.receivedAt)}</TableCell>
                  <TableCell>{row.name ? t(row.name.en, row.name.zh) : '-'}</TableCell>
                  <TableCell>{outcome(t, row.outcome)}</TableCell>
                  <TableCell>+{row.xp}</TableCell>
                  <TableCell>
                    <button onClick={() => setScan(row)}>{t('View scan', '查看扫描')}</button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!p.items.length && <NoResults>{t('No scans yet.', '暂无扫描记录。')}</NoResults>}
          {paging}
        </section>
      </div>

      {scan && (
        <div>
          <Timeline inspect={inspect} t={t} item={scan} close={() => setScan(undefined)} />
        </div>
      )}
    </>
  )
}
