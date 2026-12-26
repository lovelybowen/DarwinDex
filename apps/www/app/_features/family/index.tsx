import { Down } from '../../_ui/down'
import { Artwork } from '../../_ui/artwork'
import kingfisher from '../../_art/secrets/kingfisher.webp'
import fox from '../../_art/secrets/fox.webp'
import mallard from '../../_art/secrets/mallard.webp'
import rabbit from '../../_art/secrets/rabbit.webp'
import { Scenery } from '../../_ui/scenery'
import { useEffect, useState } from 'react'
import { useNearby } from '../../_ui/use-nearby'
import { Portrait, Speech, sampleAnimals } from '../collection'
import { Butterfly, Sparkles } from './woodland'
import motion from './motion.module.css'
import s from './family.module.css'

const riddles = [
  [
    sampleAnimals.kingfisher,
    kingfisher,
    'Why does a kingfisher turn its fish around?',
    '翠鸟为什么要把小鱼转个方向再吃？',
  ],
  [sampleAnimals.fox, fox, 'What does a fox use as a blanket?', '天冷了，赤狐用什么当小毯子？'],
  [sampleAnimals.mallard, mallard, 'Why is that duck upside down?', '绿头鸭为什么把尾巴翘出水面？'],
  [sampleAnimals.rabbit, rabbit, 'How many rabbits live in one burrow?', '一个兔洞里只住着一只兔子吗？'],
] as const

export function Secrets({ zh }: { zh: boolean }) {
  const { ref, ready } = useNearby<HTMLElement>()
  const [active, setActive] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setActive((entry?.intersectionRatio ?? 0) >= 0.25),
      {
        threshold: 0.25,
      },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [ref])
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<'ask' | 'answer' | 'review'>('ask')
  const shown = phase === 'answer'
  const [animal, illustration, en, cn] = riddles[index]!
  const lang = zh ? 1 : 0
  const question = zh ? cn : en
  const answer = animal.fact[lang]
  return (
    <section
      id="secrets"
      ref={ref}
      data-ready={ready}
      tabIndex={-1}
      className={s.secrets}
      data-active={active}
      data-shown={shown}
    >
      {ready && <Scenery name="forest-bank" />}
      {active && <Sparkles />}
      <h2>{zh ? '动物的小秘密' : 'Animal Secrets'}</h2>
      <div className={s.station}>
        <figure key={animal.tier}>
          {active && <Butterfly />}
          <div className={s.crop}>
            {ready && (
              <Artwork
                src={typeof illustration === 'string' ? illustration : illustration.src}
                preview={illustration.blurDataURL}
                width={452}
                height={452}
                alt=""
                failureLabel={zh ? '插画暂不可用' : 'Illustration unavailable'}
              />
            )}
          </div>
          <figcaption>{animal.name[lang]}</figcaption>
          {shown && <Sparkles burst />}
        </figure>
        <div className={s.quiz} data-conversation="">
          <div className={s.guide}>
            {ready ? <Portrait inline /> : <span aria-hidden="true" />} {zh ? '林博士' : 'Dr. Lin'}
          </div>
          <div aria-live="polite">
            <h3 key={animal.tier}>
              {active && phase === 'ask' ? (
                <Speech key={question} line={question} zh={zh} inline />
              ) : (
                question
              )}
            </h3>
          </div>
          <div className={s.actions}>
            <button
              aria-controls="answer"
              aria-expanded={shown}
              onClick={() => setPhase(shown ? 'review' : 'answer')}
            >
              {shown ? (zh ? '收起答案' : 'Hide answer') : zh ? '揭晓答案' : 'Reveal answer'}
            </button>
            <button
              onClick={() => {
                setPhase('ask')
                setIndex((index + 1) % riddles.length)
              }}
            >
              {zh ? '换一个秘密' : 'Next secret'}
            </button>
          </div>
          <div aria-live="polite" className={motion.answer}>
            <div>
              <p id="answer" hidden={!shown}>
                {active && shown ? <Speech key={answer} line={answer} zh={zh} inline /> : answer}
              </p>
            </div>
          </div>
        </div>
      </div>
      <Down to="collection" label={zh ? '前往精选收藏' : 'Go to Collection'} />
    </section>
  )
}

export function Parents({ zh }: { zh: boolean }) {
  const { ref, ready } = useNearby<HTMLElement>()
  return (
    <section id="parents" ref={ref} data-ready={ready} tabIndex={-1} className={s.parents}>
      <div className={s.river} aria-hidden="true">
        {ready && (
          <>
            <Scenery name="kingfisher-walk" />
            <i />
            <i />
            <i />
            <i />
            <i />
          </>
        )}
      </div>
      <div className={s.letter}>
        <strong>
          <svg viewBox="0 0 24 20" width="24" height="20" fill="currentColor" aria-hidden="true">
            <path d="M0 3h24v16H0z" />
            <path fill="#a85b29" d="M0 5h3v2h3v2h3v2h6V9h3V7h3V5h3v3h-3v2h-3v2h-3v2H9v-2H6v-2H3V8H0z" />
            <path fill="#fff1b6" d="M0 3h24v2H0z" />
          </svg>
          {zh ? '给家长的一封信' : 'A Letter to Parents'}
        </strong>
        {zh ? (
          <>
            <h2>趁他还愿意，拉着你去看一只蚂蚁。</h2>
            <p>不知道从什么时候开始，我们走路越来越快，很少再为一只蝴蝶停下脚步。</p>
            <p>可孩子不一样。</p>
            <p>
              一只蜗牛能让他蹲上好久，一只麻雀能让他兴奋半天。而每当他发现了什么，总会迫不及待地回过头来，喊一声：“快来看！”
            </p>
            <p>
              或许有一天，他会拥有自己的世界，有自己的朋友，有更远的地方想去。那些拉着你的手，走走停停的日子，也会在不经意间成为回忆。
            </p>
            <p>我们做了 DarwinDex，希望给你们多一个一起出发的理由。</p>
            <p>多年以后，当你们再次翻开这本图鉴，也许早已忘了那只蝴蝶叫什么名字。</p>
            <p className={s.closing}>但你们还记得，那天是一起去的。</p>
          </>
        ) : (
          <>
            <h2>While they still take your hand to show you an ant.</h2>
            <p>When did we start walking so fast that we hardly ever stop for a butterfly?</p>
            <p>Children still do.</p>
            <p>
              They’ll crouch beside a snail for ages. A sparrow can make their day. And the moment they
              spot something, they turn to you and call, “Come see!”
            </p>
            <p>
              One day they’ll have their own friends, their own world, and farther places to go. Before
              you know it, those slow walks, hand in hand, will be a memory.
            </p>
            <p>We made DarwinDex to give you one more reason to go exploring together.</p>
            <p>Years later, you’ll open your Dex and wonder what that butterfly was called.</p>
            <p className={s.closing}>But you’ll remember being there together.</p>
          </>
        )}
        <div className={s.signature}>{zh ? '—— DarwinDex 团队' : '— The DarwinDex team'}</div>
        <small>
          <svg viewBox="0 0 16 18" width="16" height="18" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M5 0h6v2h2v5h2v10H1V7h2V2h2zm0 7h6V3H5zm2 3v4h2v-4z" />
          </svg>
          <span>
            {zh ? '由成年人登录和拍摄。' : 'Adults sign in and take photos. '}
            <span>{zh ? '分享图不含原照和坐标。' : 'Shared cards exclude photos and coordinates.'}</span>
          </span>
        </small>
      </div>
      <Down to="faq" label={zh ? '前往常见问题' : 'Go to FAQ'} />
    </section>
  )
}
