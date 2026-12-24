'use client'

import { useContext, useEffect, useState } from 'react'
import { EntryLanguage } from './entry-language'
import { Handheld } from './handheld'
import { RecoveryScene } from './recovery-scene'
import s from './recovery.module.css'

type Props =
  | { kind: 'missing' | 'broken' }
  | {
      kind: 'connection' | 'scan'
      english: boolean
      retry: () => void
      busy?: boolean
    }

export function Recovery(props: Props) {
  const initial = useContext(EntryLanguage)
  const english = 'english' in props ? props.english : initial === 'en'
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [offline, setOffline] = useState(false)
  const busy = 'busy' in props && props.busy
  useEffect(() => {
    if (!('retry' in props)) return
    const update = () => setOffline(!navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [props.kind])
  const scene = 'retry' in props ? (offline ? 'offline' : 'service') : props.kind
  const [title, heading, detail, action] = (
    {
      missing: [
        '404',
        tr('好像迷路了', 'Off the trail'),
        tr(
          '这个页面不存在，可能是链接有误或已过期。',
          'This page doesn’t exist. The link may be incorrect or out of date.',
        ),
        tr('返回首页', 'BACK HOME'),
      ],
      broken: [
        tr('探索中断', 'INTERRUPTED'),
        tr('探索设备出了点问题', 'Something went wrong'),
        tr('页面没能正常显示，请重新加载。', 'This page couldn’t be displayed. Reload it to try again.'),
        tr('重新加载', 'RELOAD'),
      ],
      offline: [
        tr('连接中断', 'OFFLINE'),
        tr('网络连接已断开', 'You’re offline'),
        tr('请检查无线网络或移动数据连接。', 'Check your Wi-Fi or mobile data connection.'),
        tr('重新连接', 'RECONNECT'),
      ],
      service: [
        tr('连接中断', 'DISCONNECTED'),
        tr('暂时无法连接服务', 'Can’t reach DarwinDex'),
        tr('请检查网络连接，或稍后再试。', 'Check your connection or try again in a moment.'),
        tr('重新连接', 'RECONNECT'),
      ],
    } as const
  )[scene]
  const scan = props.kind === 'scan'
  function recover() {
    if ('retry' in props) props.retry()
    else if (props.kind === 'missing') location.replace('/')
    else location.reload()
  }
  return (
    <Handheld
      english={english}
      title={title}
      blocked
      primary={
        <button type="button" data-key="main" disabled={busy} onClick={recover}>
          {busy ? tr('正在连接…', 'CONNECTING…') : scan ? tr('重试', 'TRY AGAIN') : action}
        </button>
      }
    >
      <section className={s.screen}>
        <RecoveryScene kind={scene} />
        <div role="status">
          <h1>{heading}</h1>
          <p>
            {busy
              ? tr('正在重新连接…', 'Reconnecting…')
              : scan
                ? tr('暂时无法核对扫描，请联网后重试。', 'Can’t check your scan. Reconnect and retry.')
                : detail}
          </p>
        </div>
      </section>
    </Handheld>
  )
}
