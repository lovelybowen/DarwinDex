'use client'

import { prefersChinese, saveLanguage } from '@darwindex/design/language'
import { useEffect, useState, useCallback, type ReactNode } from 'react'
import { PlayerAuth, usePlayerTabs } from './_features/auth'
import { FeedbackScope, useFeedback } from './_features/feedback'
import { Guide } from './_features/cards'
import { Dex, DexReader } from './_features/dex'
import { Profile, type DeletionChallenge, type DocumentReturn } from './_features/profile'
import { ScanFlow } from './_features/scanner'

export default function PlayerEntry() {
  const tabs = usePlayerTabs()
  return <PlayerApp key={tabs.revision} tabs={tabs} />
}

function PlayerApp({ tabs }: { tabs: ReturnType<typeof usePlayerTabs> }) {
  const [english, setEnglish] = useState(false)
  const [screen, setScreen] = useState<'scanner' | 'dex' | 'profile' | 'collected'>('scanner')
  const [challenge, setChallenge] = useState<DeletionChallenge>()
  const [documentReturn, setDocumentReturn] = useState<DocumentReturn>()
  const [returning, setReturning] = useState(false)
  useEffect(() => {
    setEnglish(!prefersChinese())
  }, [])

  const resetNavigation = useCallback(() => {
    setDocumentReturn(undefined)
    setReturning(false)
    setScreen('scanner')
  }, [])

  return (
    <PlayerAuth scope={FeedbackScope} tabs={tabs} english={english} onExpire={resetNavigation}>
      {({ player, sessionTag, signIn, busy, notice, logout }) => {
        const source = (children: ReactNode) => (
          <CardReturn
            playerId={player.id}
            english={english}
            signIn={signIn}
            scan={() => setScreen('scanner')}
            dex={() => setScreen('dex')}
          >
            {children}
          </CardReturn>
        )
        if (screen === 'scanner')
          return source(
            <ScanFlow
              Guide={Guide}
              playerId={player.id}
              signIn={signIn}
              english={english}
              returning={returning}
              navigate={(destination, live) => {
                if (live) setReturning(true)
                setScreen(destination)
              }}
            />,
          )
        if (screen === 'dex' || screen === 'collected')
          return source(
            <Dex
              collected={screen === 'collected'}
              playerId={player.id}
              english={english}
              scan={() => setScreen('scanner')}
              profile={() => setScreen('profile')}
              signIn={signIn}
            />,
          )
        return source(
          <Profile
            deleted={tabs.sessionChanged}
            challenge={
              challenge?.owner === player.id && challenge.tag === sessionTag ? challenge : undefined
            }
            setChallenge={setChallenge}
            documentReturn={
              documentReturn?.owner === player.id && documentReturn.tag === sessionTag
                ? documentReturn
                : undefined
            }
            setDocumentReturn={setDocumentReturn}
            sessionTag={sessionTag}
            player={player}
            english={english}
            signIn={signIn}
            busy={busy}
            notice={notice}
            scan={() => setScreen('scanner')}
            dex={() => setScreen('dex')}
            collected={() => setScreen('collected')}
            logout={logout}
            changeLanguage={() => {
              saveLanguage(english ? 'zh' : 'en')
              setEnglish(!english)
            }}
          />,
        )
      }}
    </PlayerAuth>
  )
}

function CardReturn({
  children,
  playerId,
  english,
  signIn,
  scan,
  dex,
}: {
  children: ReactNode
  playerId: string
  english: boolean
  signIn: () => void
  scan: () => void
  dex: () => void
}) {
  const { restore } = useFeedback()
  const [source, setSource] = useState(restore)
  const [unread, updateUnread] = useState(false)
  if (!source) return children
  return (
    <DexReader
      playerId={playerId}
      slot={source.slot}
      initialId={source.id}
      english={english}
      signIn={signIn}
      unread={unread}
      updateUnread={updateUnread}
      back={() => {
        setSource(undefined)
        dex()
      }}
      scan={() => {
        setSource(undefined)
        scan()
      }}
    />
  )
}
