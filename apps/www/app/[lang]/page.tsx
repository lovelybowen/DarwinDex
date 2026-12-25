'use client'

import { useNearby } from '../_ui/use-nearby'
import { Navigation } from '../_ui/navigation'
import action from '@darwindex/ui/action.module.css'
import { useLanguage } from '../_ui/language'
import { useSectionScroll } from '../_ui/section-scroll'
import { useEffect, useState } from 'react'
import { Collection } from '../_features/collection'
import { Faq } from '../_features/faq'
import { Forest, Still } from '../_features/forest'
import { Demo } from '../_features/demo'
import site from '../_ui/navigation.module.css'
import s from '../home.module.css'

function Entry({ zh, hero = false }: { zh: boolean; hero?: boolean }) {
  const free = zh ? '免费体验' : 'Free to play'
  const download = zh ? '无需下载' : 'No download required'
  return (
    <div className={s.entry}>
      <div className={s.qr}>
        <img src="/h5.png" alt={zh ? 'DarwinDex 玩家端二维码' : 'QR code for the DarwinDex app'} />
        <div>
          <b>{zh ? (hero ? '扫码探索' : '扫码开始探索') : 'Scan to start exploring'}</b>
          <span>{free}</span>
          <span>{download}</span>
        </div>
      </div>
      <div className={s.direct}>
        <a className={action.primary} href="https://app.darwindex.app/">
          {zh ? '开始探索' : 'Start Exploring'}
        </a>
        <span>
          {free} · {download}
        </span>
      </div>
    </div>
  )
}

export default function Home() {
  useSectionScroll()
  const valley = useNearby<HTMLDivElement>()
  const { zh, choose } = useLanguage()
  const [direct, setDirect] = useState<boolean>()
  useEffect(() => {
    // A tablet in landscape and a desktop window may have exactly the same dimensions.
    const mobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent)
    const ipad = navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)
    setDirect(mobile || ipad || matchMedia('(pointer: coarse) and (hover: none)').matches)
  }, [])
  return (
    <div className={`${site.site} ${s.site}`} data-direct={direct}>
      <Navigation home zh={zh} choose={choose} />
      <main className={s.home}>
        <section className={s.hero} id="top" tabIndex={-1}>
          <div aria-hidden="true" className={s.treetops}>
            <Still direct={direct} />
          </div>
          <div className={s.forest} aria-hidden="true">
            <Forest direct={direct} />
          </div>
          <div className={s.world}>
            <div className={s.copy}>
              <div className={s.masthead}>
                <img src="/brand.svg" alt="DarwinDex" width="492" height="104" />
              </div>
              <h1>
                {zh ? '出发吧！' : 'Let’s Go,'}
                <br />
                {zh ? '动物探索家！' : 'Wildlife Explorers!'}
              </h1>
              <p>
                {zh ? (
                  <>
                    像收集<strong>宝可梦</strong>一样，
                    <br />
                    收集现实世界的动物。
                  </>
                ) : (
                  <>
                    Collect real-world animals just like you collect <strong>Pokémon</strong>.
                  </>
                )}
              </p>
              <Entry zh={zh} hero />
            </div>
            <a className={s.down} href="#how" aria-label={zh ? '向下浏览' : 'Scroll down'}>
              <svg aria-hidden="true" width="28" height="24" viewBox="0 0 28 24" fill="currentColor">
                <path d="M0 0h6v3h5v3h6V3h5V0h6v4h-5v3h-5v3h-8V7H5V4H0z" />
                <path transform="translate(0 11)" d="M0 0h6v3h5v3h6V3h5V0h6v4h-5v3h-5v3h-8V7H5V4H0z" />
              </svg>
            </a>
          </div>
        </section>
        <section className={s.guide} id="how" tabIndex={-1}>
          <Demo zh={zh} />
        </section>
        <Collection zh={zh} />
        <Faq zh={zh}>
          <aside className={s.again} id="explore" tabIndex={-1}>
            <div ref={valley.ref} data-ready={valley.ready} className={s.scene} />
            <div>
              <h2>{zh ? '准备好探索了吗？' : 'Ready to explore?'}</h2>
              <Entry zh={zh} />
            </div>
          </aside>
        </Faq>
      </main>
    </div>
  )
}
