'use client'

import { prefersChinese, saveLanguage } from '@darwindex/design/language'
import { useEffect, useState, useCallback } from 'react'
import { PlayerAuth, usePlayerTabs } from './_features/auth'
import { FeedbackScope } from './_features/feedback'
import { Guide } from './_features/cards'
import { Dex } from './_features/dex'
import { Profile } from './_features/profile'
import { ScanFlow } from './_features/scanner'

export default function PlayerEntry() {
  const tabs = usePlayerTabs()
  return <PlayerApp key={tabs.revision} tabs={tabs} />
}

function PlayerApp({ tabs }: { tabs: ReturnType<typeof usePlayerTabs> }) {
  const [english, setEnglish] = useState(false)
  const [screen, setScreen] = useState<'scanner' | 'dex' | 'profile' | 'collected'>('scanner')
  const [returning, setReturning] = useState(false)
  useEffect(() => {
    setEnglish(!prefersChinese())
  }, [])

  const resetNavigation = useCallback(() => {
    setReturning(false)
    setScreen('scanner')
  }, [])

  return (
    <PlayerAuth scope={FeedbackScope} tabs={tabs} english={english} onExpire={resetNavigation}>
      {({ player, signIn, busy, notice, logout }) => {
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
                setScreen(destination)
              }}
            />
          )
        if (screen === 'dex' || screen === 'collected')
          return (
            <Dex
              collected={screen === 'collected'}
              playerId={player.id}
              english={english}
              scan={() => setScreen('scanner')}
              profile={() => setScreen('profile')}
              signIn={signIn}
            />
          )
        return (
          <Profile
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
          />
        )
      }}
    </PlayerAuth>
  )
}
