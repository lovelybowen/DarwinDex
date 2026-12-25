'use client'

import previews from '../_art/previews.module.css'
import { Scenery } from '../_ui/scenery'
import { useNearby } from '../_ui/use-nearby'
import { Navigation } from '../_ui/navigation'
import action from '@darwindex/ui/action.module.css'
import { useLanguage } from '../_ui/language'
import { useSectionScroll } from '../_ui/section-scroll'
import { useEffect, useState } from 'react'
import { Collection } from '../_features/collection'
import { Faq } from '../_features/faq'
import { Forest, Still } from '../_features/forest'
import { Secrets, Parents } from '../_features/family'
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
      <main className={`${s.home} ${previews.scenes}`}>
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
                    孩子收藏的是一张张<strong>动物卡片</strong>，
                    <br />
                    你收藏的是一段段<strong>童年时光</strong>。
                  </>
                ) : (
                  <>
                    Your child collects <strong>animal cards</strong>.
                    <br />
                    You collect <strong>memories</strong> of them growing up.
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
        <Secrets zh={zh} />
        <Collection zh={zh} />
        <Parents zh={zh} />
        <Faq zh={zh}>
          <aside className={s.again} id="explore" tabIndex={-1}>
            <div ref={valley.ref} className={s.scene}>
              {valley.ready && <Scenery name="valley" />}
            </div>
            <div>
              <h2>{zh ? '一起去发现吧！' : 'Let’s explore together!'}</h2>
              <Entry zh={zh} />
            </div>
          </aside>
        </Faq>
      </main>
    </div>
  )
}
