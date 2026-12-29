import { ListPager } from '../../_ui/list-pager'
import { useActivity, type Query } from './use-activity'
import { WorkspaceNav, type WorkspaceProps } from '../../_ui/workspace-nav'
import { stamp } from '../../_lib/stamp'
import { actions, Context } from './details'
import ui from '../../_ui/workspace.module.css'
import { Button } from '../../_ui/base/button'
import { Badge } from '../../_ui/base/badge'
import { Input } from '../../_ui/base/input'
import { NativeSelect } from '../../_ui/base/native-select'
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '../../_ui/base/table'
import { FieldGroup, Field, FieldLabel } from '../../_ui/base/field'
import { CircleCheck, CircleX, RotateCcw } from 'lucide-react'
import css from './activity.module.css'

export function Activity(props: WorkspaceProps) {
  if (!props.email)
    return (
      <main lang={props.lang}>
        {props.retry ? (
          <button onClick={props.retry}>{props.t('Retry', '重试')}</button>
        ) : (
          props.t('Please wait…', '请稍候…')
        )}
      </main>
    )
  return <Log key={props.email} {...props} />
}

function Log(props: WorkspaceProps) {
  const { t, lang, recheck } = props
  const { filter, change, data, failed, invalid, reset } = useActivity(recheck)
  const { range, start, end, page = 1 } = filter
  const labels = actions(t)
  const first = (page - 1) * 8
  const actor = t('Administrator ID', '管理员编号')
  const object = t('Object ID or version', '对象编号或版本')
  return (
    <main lang={lang} className={ui.workspace}>
      <WorkspaceNav
        {...props}
        section="activity"
        reset={() => change({ page })}
        timestamp={data && stamp(data.asOf, true) + ' UTC'}
      >
        <div className="admin-ui grid min-w-0 gap-5 p-4 lg:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 data-slot="page-title" className="text-2xl font-semibold tracking-tight">
              {t('Activity Logs', '操作日志')}
            </h1>
            <Button variant="outline" onClick={reset}>
              <RotateCcw data-icon="inline-start" />
              {t('Reset filters', '重置筛选')}
            </Button>
          </div>
          <div className="min-w-0 rounded-xl border bg-card shadow-sm">
            <FieldGroup className="grid grid-cols-1 gap-4 border-b p-5 sm:grid-cols-2 xl:grid-cols-[1.3fr_1.3fr_1fr_1.2fr_1fr]">
              {(['object', 'actor'] as const).map((key) => (
                <Field key={key} className="min-w-0">
                  <FieldLabel htmlFor={key}>{key === 'object' ? object : actor}</FieldLabel>
                  <Input
                    id={key}
                    type="search"
                    maxLength={key === 'object' ? 80 : 36}
                    value={filter[key] ?? ''}
                    onChange={(e) => change({ [key]: e.target.value || undefined })}
                  />
                </Field>
              ))}
              <Field className="min-w-0">
                <FieldLabel htmlFor="range">{t('Time · UTC', '时间 · UTC')}</FieldLabel>
                <NativeSelect
                  id="range"
                  value={range}
                  onChange={(e) => change({ range: e.target.value })}
                >
                  <option value="1">{t('Today', '今天')}</option>
                  {[7, 30, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} {t('days', '天')}
                    </option>
                  ))}
                  <option value="365">{t('365 days', '365 天')}</option>
                  <option value="custom">{t('Date range', '起止日期')}</option>
                </NativeSelect>
              </Field>
              <Field className="min-w-0">
                <FieldLabel htmlFor="action">{t('Action', '动作')}</FieldLabel>
                <NativeSelect
                  id="action"
                  value={filter.action ?? ''}
                  onChange={(e) => change({ action: (e.target.value as Query['action']) || undefined })}
                >
                  <option value="">{t('All actions', '全部动作')}</option>
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="min-w-0">
                <FieldLabel htmlFor="result">{t('Result', '结果')}</FieldLabel>
                <NativeSelect
                  id="result"
                  value={filter.result ?? ''}
                  onChange={(e) => change({ result: (e.target.value as Query['result']) || undefined })}
                >
                  <option value="">{t('All results', '全部结果')}</option>
                  <option value="success">{t('Success', '成功')}</option>
                  <option value="failure">{t('Failed', '失败')}</option>
                </NativeSelect>
              </Field>
              {range === 'custom' && (
                <>
                  <Field>
                    <FieldLabel htmlFor="start">{t('From · UTC', '开始 · UTC')}</FieldLabel>
                    <Input
                      id="start"
                      type="date"
                      value={start}
                      onChange={(e) => change({ start: e.target.value })}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="end">{t('Through · UTC', '结束 · UTC')}</FieldLabel>
                    <Input
                      id="end"
                      type="date"
                      value={end}
                      onChange={(e) => change({ end: e.target.value })}
                    />
                  </Field>
                </>
              )}
            </FieldGroup>
            {invalid ? (
              <p className="p-8 text-center text-destructive" role="alert">
                {t('Check the date range.', '请检查起止日期。')}
              </p>
            ) : failed ? (
              <p className="p-8 text-center text-destructive" role="alert">
                {t('Unable to load logs. Check the IDs and retry.', '无法加载日志，请核对编号后重试。')}{' '}
                <Button variant="outline" onClick={() => change({ page })}>
                  {t('Retry', '重试')}
                </Button>
              </p>
            ) : !data ? (
              <p role="status" className="p-12 text-center">
                {t('Please wait…', '请稍候…')}
              </p>
            ) : (
              <>
                {!data.items.length ? (
                  <p role="status" className="p-12 text-center">
                    {t('No matching activity.', '没有匹配的操作。')}
                  </p>
                ) : (
                  <div className={css.scroll}>
                    <Table className="min-w-[860px] table-fixed" key={page}>
                      <TableHeader>
                        <TableRow>
                          {[
                            t('Time · UTC', '时间 · UTC'),
                            t('Administrator', '管理员'),
                            t('Action', '动作'),
                            t('Object', '对象'),
                            t('Reason or context', '原因或说明'),
                            t('Result', '结果'),
                          ].map((label) => (
                            <TableHead key={label}>{label}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.items.map((item) => (
                          <TableRow key={item.action + item.id}>
                            <TableCell>
                              <details>
                                <summary>
                                  {range === '1'
                                    ? new Date(item.at).toISOString().slice(11, 16)
                                    : stamp(item.at)}
                                </summary>
                                {new Date(item.at).toISOString()}
                                <small>ID · {item.id}</small>
                              </details>
                            </TableCell>
                            <TableCell>
                              {item.actor ? (
                                <details>
                                  <summary>{item.actor.slice(0, 8)}</summary>
                                  {item.actor}
                                </details>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                            <TableCell>
                              {item.action === 'grant' && item.quantity
                                ? t('Grant ' + item.quantity + ' scans', '补发 ' + item.quantity + ' 次')
                                : labels[item.action]}
                            </TableCell>
                            <TableCell>
                              {item.object && item.object.length > 12 ? (
                                <details>
                                  <summary>{item.object.slice(0, 8)}</summary>
                                  {item.object}
                                </details>
                              ) : (
                                (item.object ?? '—')
                              )}
                            </TableCell>
                            <TableCell>
                              <Context item={item} t={t} />
                            </TableCell>
                            <TableCell>
                              <Badge variant={item.success ? 'success' : 'destructive'}>
                                {item.success ? <CircleCheck /> : <CircleX />}
                                {item.success ? t('Success', '成功') : t('Failed', '失败')}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                <ListPager
                  t={t}
                  className="border-t px-5 py-4"
                  first={first}
                  count={data.items.length}
                  total={data.total}
                  previous={page > 1 ? () => change({ page: page - 1 }) : undefined}
                  next={
                    first + data.items.length < data.total ? () => change({ page: page + 1 }) : undefined
                  }
                />
              </>
            )}
          </div>
        </div>
      </WorkspaceNav>
    </main>
  )
}
