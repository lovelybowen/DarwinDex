'use client'

import { scrollToContentStart } from './_lib/scroll'
import { Bird, Fish, PawPrint, Rabbit, ScanLine, Turtle } from 'lucide-react'
import { Card, CardContent } from './_ui/base/card'
import { Button } from './_ui/base/button'
import { useEffect, useState } from 'react'
import { Activity } from './_features/activity'
import { Dashboard } from './_features/dashboard'
import { LoadingTracks } from './_ui/loading-tracks'
import { Language } from './_ui/language'
import { usePathname } from 'next/navigation'
import { useHistoryGuard } from './_lib/leave-guard'
import { sections, speciesMenus, navigateSpecies, type Section } from './_lib/sections'
import { Budgets } from './_features/budgets'
import { Players, Scans } from './_features/players'
import { Feedback } from './_features/feedback'
import { Catalog } from './_features/catalog'
import { Login, useAdminSession } from './_features/auth'

const languageKey = 'admin.language'

export default function Admin() {
  useHistoryGuard()
  const { view, account, entered, logout, returnToLogin, retry, recheck } = useAdminSession()
  const session = typeof view === 'object' ? view : undefined
  const pathname = usePathname() ?? '/'
  const playerRoute = /^\/users\/([^/]+)(\/dex)?$/.exec(pathname)
  const playerId = playerRoute?.[1]
  const scanId = /^\/scans\/([^/]+)$/.exec(pathname)?.[1]
  const speciesRoute = /^\/species\/catalog\/([^/]+)(\/edit|\/preview)?$/.exec(pathname)
  const speciesMenu = speciesMenus.find((item) => pathname === '/species/' + item.slug)?.slug
  const page =
    speciesMenu || speciesRoute
      ? 'catalog'
      : scanId
        ? 'scans'
        : playerId
          ? 'players'
          : (sections.find(({ slug }) => pathname === '/' + slug)?.key ?? 'dashboard')
  function navigate(section: Section) {
    const { slug } = sections.find(({ key }) => key === section)!
    if (section === 'catalog') return navigateSpecies('catalog')
    window.history.pushState(null, '', '/' + slug)
    scrollToContentStart()
  }
  function signOut() {
    window.history.replaceState(null, '', '/')
    void logout()
  }
  const [zh, setZh] = useState(false)
  useEffect(() => {
    try {
      setZh(localStorage.getItem(languageKey) === 'zh-CN')
    } catch {
      // Keep the default when browser storage is unavailable.
    }
  }, [])
  function chooseLanguage(chinese: boolean) {
    setZh(chinese)
    try {
      localStorage.setItem(languageKey, chinese ? 'zh-CN' : 'en')
    } catch {
      // Language switching still works for this page.
    }
  }
  const t = (en: string, cn: string) => (zh ? cn : en)
  const language = (close?: () => void) => (
    <Language zh={zh} choose={chooseLanguage} closeAccount={close} />
  )
  const heading = (title: string) => (
    <div className="row">
      <h1>{title}</h1>
      {language()}
    </div>
  )
  const lang = zh ? 'zh-CN' : 'en'
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  if (
    page !== 'dashboard' &&
    account &&
    (session || view === 'checking' || view === 'hidden' || view === 'offline')
  ) {
    const Workspace = {
      activity: Activity,
      budgets: Budgets,
      settings: Budgets,
      catalog: Catalog,
      feedback: Feedback,
      players: Players,
      scans: Scans,
    }[page]
    return (
      <Workspace
        key={account + page}
        t={t}
        lang={lang}
        language={language}
        speciesId={speciesRoute?.[1]}
        speciesMode={speciesRoute?.[2] === '/preview' ? 'preview' : 'edit'}
        speciesMenu={speciesMenu}
        playerId={playerId}
        scanId={scanId}
        dexOpen={!!playerRoute?.[2]}
        settingsOpen={page === 'settings'}
        email={session?.email}
        navigate={navigate}
        back={() => navigate('dashboard')}
        logout={signOut}
        recheck={recheck}
        retry={view === 'offline' ? retry : undefined}
      />
    )
  }
  if (session && account)
    return (
      <Dashboard
        key={account}
        t={t}
        lang={lang}
        email={session.email}
        language={language}
        logout={signOut}
        recheck={recheck}
        navigate={navigate}
      />
    )
  return (
    <main lang={lang} className="login">
      <div className="grid min-w-0 w-full max-w-[420px] gap-9">
        <div className="brand h-10 w-48 bg-left" role="img" aria-label="DarwinDex" />
        {view === 'login' ? (
          <Login t={t} zh={zh} entered={entered} heading={heading(t('Admin sign-in', '管理员登录'))} />
        ) : view === 'revoked' || view === 'offline' || view === 'logoutFailed' ? (
          <Card aria-live="polite">
            <CardContent className="grid gap-5">
              {view === 'revoked' ? (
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
                  <Button onClick={returnToLogin}>
                    {t('Return to admin sign-in', '返回管理员登录')}
                  </Button>
                  <div className="row">
                    <small>
                      {t('Only authorized email accounts can sign in.', '仅限已授权邮箱登录。')}
                    </small>
                    {language()}
                  </div>
                </>
              ) : (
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
                  <Button onClick={retry}>{t('Retry', '重试')}</Button>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <LoadingTracks label={t('Please wait…', '请稍候…')} />
        )}
      </div>
      <div aria-hidden className="login-art">
        <div className="orbit">
          <div className="mark">
            <PawPrint size={68} strokeWidth={1.6} />
          </div>
          <Bird />
          <Rabbit />
          <Fish />
          <Turtle />
          <ScanLine />
        </div>
        <div className="text-4xl font-semibold tracking-tight">DarwinDex</div>
      </div>
    </main>
  )
}
