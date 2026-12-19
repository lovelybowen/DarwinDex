'use client'

import action from '@darwindex/ui/action.module.css'
import { useState } from 'react'
import { Budgets } from './_features/budgets'
import { Catalog } from './_features/catalog'
import { Login, useAdminSession } from './_features/auth'

const primary = `primary ${action.primary}`

export default function Admin() {
  const { view, entered, logout, returnToLogin, retry, recheck } = useAdminSession()
  const [budget, setBudget] = useState<string>()
  const [catalog, setCatalog] = useState<string>()
  const session = typeof view === 'object' ? view : undefined
  const account = session && session.email + '/' + session.absoluteExpiresAt
  const [zh, setZh] = useState(false)
  const t = (en: string, cn: string) => (zh ? cn : en)
  const language = (
    <button
      type="button"
      className="language"
      aria-label={t('Switch to Chinese', '切换到英语')}
      onClick={() => setZh(!zh)}
    >
      {t('English', '简体中文')} ▾
    </button>
  )
  const heading = (title: string) => (
    <div className="row">
      <h1>{title}</h1>
      {language}
    </div>
  )
  const lang = zh ? 'zh-CN' : 'en'
  if (budget && (budget === account || view === 'checking' || view === 'hidden' || view === 'offline')) {
    return (
      <Budgets
        t={t}
        lang={lang}
        language={language}
        email={session?.email}
        back={() => setBudget(undefined)}
        logout={logout}
        recheck={recheck}
        retry={view === 'offline' ? retry : undefined}
      />
    )
  }
  if (
    catalog &&
    (catalog === account || view === 'checking' || view === 'hidden' || view === 'offline')
  ) {
    return (
      <Catalog
        t={t}
        lang={lang}
        language={language}
        email={session?.email}
        back={() => setCatalog(undefined)}
        logout={logout}
        recheck={recheck}
        retry={view === 'offline' ? retry : undefined}
      />
    )
  }
  return (
    <main lang={lang}>
      <div className="entry">
        <div className="brand" role="img" aria-label="DarwinDex" />
        {view === 'login' ? (
          <Login t={t} zh={zh} entered={entered} heading={heading(t('Admin sign-in', '管理员登录'))} />
        ) : (
          <section className="panel" aria-live="polite">
            {typeof view === 'object' ? (
              <>
                {heading(t('Admin workspace', '管理工作区'))}
                <p>{view.email}</p>
                <button onClick={() => setBudget(account)}>{t('Usage & Budget', '用量与预算')}</button>
                <button onClick={() => setCatalog(account)}>{t('Species', '物种')}</button>
                <button className={primary} onClick={logout}>
                  {t('Sign out', '退出登录')}
                </button>
              </>
            ) : view === 'revoked' ? (
              <>
                <h1>{t('Access no longer available', '管理权限已失效')}</h1>
                <p>
                  {t(
                    'Your administrator access has changed. You have been signed out of this workspace.',
                    '你的管理员权限已变更，已退出工作区。',
                  )}
                </p>
                <div className="note warn">
                  {t(
                    'The last action was not submitted. No data was changed.',
                    '上次操作未提交，数据没有变更。',
                  )}
                </div>
                <button className={primary} onClick={returnToLogin}>
                  {t('Return to admin sign-in', '返回管理员登录')}
                </button>
                <div className="row">
                  <small>
                    {t('Only authorized email accounts can sign in.', '仅限已授权邮箱登录。')}
                  </small>
                  <small>{language}</small>
                </div>
              </>
            ) : view === 'offline' || view === 'logoutFailed' ? (
              <>
                {heading(t('Admin sign-in', '管理员登录'))}
                <p role="alert">
                  {view === 'offline'
                    ? t('Unable to check access. Please retry.', '无法核验权限，请重试。')
                    : t(
                        'Sign-out was not confirmed. Retry to end this session.',
                        '退出未完成，请重试以结束会话。',
                      )}
                </p>
                <button className={primary} onClick={retry}>
                  {t('Retry', '重试')}
                </button>
              </>
            ) : (
              <p>{t('Please wait…', '请稍候…')}</p>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
