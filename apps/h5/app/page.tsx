'use client'

import { prefersChinese, saveLanguage, type LanguageCode } from '@darwindex/design/language'
import { navigate, usePlayerPage } from './_lib/player-page'
import { EntryLanguage } from './_ui/entry-language'
import { useContext, useEffect, useState, useCallback } from 'react'
import { PlayerAuth, usePlayerTabs } from './_features/auth'
import { FeedbackScope } from './_features/feedback'
import { Guide } from './_features/cards'
import { Dex } from './_features/dex'
import {
  Profile,
  type DeletionChallenge,
  type DocumentReturn,
  type ProfileDraft,
} from './_features/profile'
import { ScanFlow } from './_features/scanner'

export default function PlayerEntry() {
  const tabs = usePlayerTabs()
  const initial = useContext(EntryLanguage)
  const [language, setLanguage] = useState<LanguageCode>(initial === 'en' ? 'en' : 'zh')
  useEffect(() => {
    // Migrate legacy per-host preferences without overriding the request language on first visits.
    if (document.cookie.includes('darwindex_language=')) setLanguage(prefersChinese() ? 'zh' : 'en')
  }, [])
  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : language
  }, [language])
  function changeLanguage(next: LanguageCode) {
    saveLanguage(next)
    setLanguage(next)
  }
  return (
    <PlayerApp key={tabs.revision} tabs={tabs} language={language} changeLanguage={changeLanguage} />
  )
}

function PlayerApp({
  tabs,
  language,
  changeLanguage,
}: {
  tabs: ReturnType<typeof usePlayerTabs>
  language: LanguageCode
  changeLanguage: (next: LanguageCode) => void
}) {
  const english = language === 'en'
  const page = usePlayerPage()
  const screen = !page || page === 'verify-email' ? 'scanner' : page
  const [edit, setEdit] = useState<{ owner: string; tag: string; draft: ProfileDraft }>()
  useEffect(() => setEdit(undefined), [page])
  const [challenge, setChallenge] = useState<DeletionChallenge>()
  const [documentReturn, setDocumentReturn] = useState<DocumentReturn>()
  const [returning, setReturning] = useState(false)

  const resetNavigation = useCallback(() => {
    setDocumentReturn(undefined)
    setReturning(false)
    navigate(undefined, true)
  }, [])

  return (
    <PlayerAuth scope={FeedbackScope} tabs={tabs} english={english} onExpire={resetNavigation}>
      {({ player, sessionTag, signIn, busy, notice, logout }) => {
        if (screen === 'scanner')
          return (
            <ScanFlow
              Guide={Guide}
              playerId={player.id}
              signIn={signIn}
              english={english}
              returning={returning}
              navigate={(destination, live) => {
                if (live) setReturning(true)
                navigate(destination)
              }}
            />
          )
        if (screen === 'dex' || screen === 'collected' || screen === 'paused')
          return (
            <Dex
              key={screen}
              paused={screen === 'paused'}
              collected={screen === 'collected'}
              playerId={player.id}
              english={english}
              scan={() => navigate('scanner')}
              profile={() => navigate('profile')}
              signIn={signIn}
            />
          )
        return (
          <Profile
            draft={edit?.owner === player.id && edit.tag === sessionTag ? edit.draft : undefined}
            rememberDraft={(draft) =>
              setEdit(draft && sessionTag ? { owner: player.id, tag: sessionTag, draft } : undefined)
            }
            deleted={tabs.sessionChanged}
            challenge={
              challenge?.owner === player.id && challenge.tag === sessionTag ? challenge : undefined
            }
            setChallenge={setChallenge}
            documentReturn={documentReturn}
            setDocumentReturn={setDocumentReturn}
            sessionTag={sessionTag}
            player={player}
            language={language}
            signIn={signIn}
            busy={busy}
            notice={notice}
            scan={() => navigate('scanner')}
            dex={() => navigate('dex')}
            logout={logout}
            changeLanguage={changeLanguage}
          />
        )
      }}
    </PlayerAuth>
  )
}
