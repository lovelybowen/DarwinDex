import { Down } from '../../_ui/down'
import { Scenery } from '../../_ui/scenery'
import { useEffect, useRef, useState } from 'react'
import { useNearby } from '../../_ui/use-nearby'
import { Artwork } from '../../_ui/artwork'
import bird from '../../_art/discovery-bird.avif'
import rabbit from '../../_art/discovery-rabbit.avif'
import scannerEN from '../../_art/scanner-en.avif'
import scannerZH from '../../_art/scanner-zh.avif'
import capybaraArt from '../../_art/capybara.avif'
import s from './demo.module.css'

const story = [
  [
    'Discover.',
    '发现',
    'Spot a capybara nibbling grass by the stream.',
    '溪边的水豚，正慢悠悠地嚼着草。',
  ],
  [
    'Scan.',
    '扫描',
    'Stay back and take a photo to identify your find.',
    '保持距离，拍张照片，认认它是谁。',
  ],
  [
    'Collect.',
    '收藏',
    'Save your pixel card to light up the capybara in your Dex.',
    '收下像素卡，点亮图鉴里的水豚。',
  ],
] as const

function ScanGuide({ zh }: { zh: boolean }) {
  const text = zh ? '圆耳宽鼻，是水豚！' : 'Round ears, wide nose… a capybara!'
  return (
    <span className={s.guide}>
      <img src="/lin.webp" alt="" />
      <b>{zh ? '林博士' : 'DR. LIN'}</b>
      <span className={s.voice}>{text}</span>
      <span aria-hidden="true">
        {Array.from(text, (letter, i) => (
          <span key={i} style={{ animationDelay: `${1550 + i * (zh ? 50 : 20)}ms` }}>
            {letter}
          </span>
        ))}
      </span>
    </span>
  )
}

// Cell indices in the 6 × 6 atlas. Repeat each strip exactly once for a seamless loop.
const capybara = 13
const reels = [
  [capybara, 0, 1, 2, capybara, 3, 4, 5],
  [6, 7, 8, 9, 10, 11, 25, 28],
  [12, 14, 15, 16, 17, 34, 31, 29],
  [18, 19, 20, 21, 22, 23, 35, 5],
  [24, 25, 26, 27, 28, 29, 6, 8],
  [30, capybara, 32, 33, 34, capybara, 35, 31],
  [11, 9, 7, 10, 23, 24, 21, 18],
  [2, 4, capybara, 30, 1, 0, capybara, 3],
]

function Wildlife({ collected }: { collected: boolean }) {
  return (
    <div className={s.wildlife} aria-hidden="true" data-lit={collected}>
      {reels.map((cells, row) => (
        <div className={s.strip} key={row}>
          <div
            className={s.reel}
            style={{
              animationDuration: `${94 + ((row * 17) % 43)}s`,
              animationDelay: `-${row * 9 + 2}s`,
            }}
          >
            {[...cells, ...cells].map((id, index) => (
              <span
                key={index}
                data-animal={id === capybara ? 'capybara' : undefined}
                data-number={String(id + 1).padStart(3, '0')}
                style={{ backgroundPosition: `${(id % 6) * 20}% ${Math.floor(id / 6) * 20}%` }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function CapybaraCard({ zh }: { zh: boolean }) {
  const face = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    let current = true
    import('@darwindex/ui/poster')
      .then(({ drawPoster }) =>
        drawPoster({
          sample: true,
          art: '/capybara-card.webp',
          english: !zh,
          name: zh ? '水豚' : 'Capybara',
          scientificName: 'Hydrochoerus hydrochaeris',
          tier: 'rare',
          stats: [88, 52, 73, 64, 78, 59],
          traits: zh ? '圆耳朵、棕褐色粗毛、嘴角叼着青草' : 'Round ears, brown coat, a blade of grass',
          fact: zh
            ? '水豚的眼睛、耳朵和鼻孔都靠近头顶，泡在水里也能观察四周。'
            : 'High-set eyes, ears and nostrils let capybaras watch the world while soaking in water.',
        }),
      )
      .then((canvas) => {
        if (current) {
          face.current?.replaceChildren(canvas)
          setStatus('ready')
        }
      })
      .catch(() => {
        if (current) setStatus('failed')
      })
    return () => {
      current = false
    }
  }, [zh])

  return (
    <div
      className={s.poster}
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return
        const card = event.currentTarget
        const bounds = card.getBoundingClientRect()
        const x = (event.clientX - bounds.left) / bounds.width
        const y = (event.clientY - bounds.top) / bounds.height
        card.style.setProperty('--light', `${x * 100}% ${y * 100}%`)
        card.style.setProperty('--angle', `${100 + x * 40}deg`)
      }}
      role="img"
      aria-label={zh ? '水豚稀有收藏卡，官方样例' : 'Rare capybara card, official example'}
    >
      <div ref={face} />
      {status !== 'ready' && (
        <div
          className={s.developing}
          data-pending={status === 'loading'}
          style={{ backgroundImage: `url("${capybaraArt.blurDataURL}")` }}
        >
          <span>
            {status === 'loading'
              ? zh
                ? '正在绘制水豚卡片…'
                : 'Drawing your capybara…'
              : zh
                ? '水豚 · 官方样例'
                : 'Capybara · Official example'}
          </span>
        </div>
      )}
      {status === 'ready' && (
        <div className={s.finish} aria-hidden="true">
          <span className={s.foil} />
          <span className={s.reflection} />
          <span className={s.stars}>
            <i />
            <i />
            <i />
          </span>
          <span className={s.dust}>
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      )}
    </div>
  )
}

function Encounter({ zh, step }: { zh: boolean; step: number }) {
  const scanner = zh ? scannerZH : scannerEN
  // Localized captures from the H5 scanner using the camera fixture and the demo photo.
  if (step === 1)
    return (
      <div className={s.scene} data-step={step}>
        <div className={s.device}>
          <div className={s.phone}>
            <div className={s.glass}>
              <div className={s.screen}>
                <Artwork
                  key={scanner.src}
                  avif={scanner.src}
                  preview={scanner.blurDataURL}
                  width={390}
                  height={744}
                  failureLabel={zh ? '扫描示例暂不可用' : 'Scan preview unavailable'}
                  src={zh ? '/scanner-zh.webp' : '/scanner-en.webp'}
                  alt={
                    zh
                      ? 'DarwinDex 扫描器正在分析水豚照片'
                      : 'DarwinDex scanner analyzing a capybara photo'
                  }
                />
                <div className={s.viewfinder}>
                  <div className={s.beam} />
                  <ScanGuide zh={zh} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  return (
    <div className={s.scene} data-step={step}>
      {step === 2 ? (
        <CapybaraCard key={String(zh)} zh={zh} />
      ) : (
        <div className={s.stack}>
          <div className={s.bird}>
            <Artwork
              avif={bird.src}
              src="/discovery-bird.webp"
              preview={bird.blurDataURL}
              width={640}
              height={640}
              alt=""
            />
          </div>
          <div className={s.rabbit}>
            <Artwork
              avif={rabbit.src}
              src="/discovery-rabbit.webp"
              preview={rabbit.blurDataURL}
              width={640}
              height={640}
              alt=""
            />
          </div>
          <div className={s.frame}>
            <div className={s.picture}>
              <Artwork
                avif={capybaraArt.src}
                preview={capybaraArt.blurDataURL}
                src="/capybara.webp"
                failureLabel={zh ? '水豚照片暂不可用' : 'Photo unavailable'}
                width={1254}
                height={1254}
                alt={zh ? '溪边叼着青草的水豚' : 'A capybara eating grass by a stream'}
              />
              <div className={s.focus} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function Demo({ zh }: { zh: boolean }) {
  const { ref: demo, ready } = useNearby<HTMLDivElement>(-1)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [step, setStep] = useState(0)
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [still, setStill] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let inView = false
    const sync = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = (entry?.intersectionRatio ?? 0) >= 0.35
        sync()
      },
      { threshold: 0.35 },
    )
    observer.observe(demo.current!)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  function select(index: number, immediate = paused) {
    setStill(immediate)
    setStep((index + story.length) % story.length)
    setRound((value) => value + 1)
  }

  return (
    <div
      className={s.demo}
      ref={demo}
      data-ready={ready}
      data-running={visible && !paused}
      data-still={still}
    >
      {ready && <Scenery name="valley" />}
      {ready && <Wildlife collected={step === 2} />}
      <h2>{zh ? '玩法介绍' : 'How It Works'}</h2>
      <div
        className={s.content}
        onTouchStart={(event) => {
          const touch = event.touches[0]!
          start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
        }}
        onTouchCancel={() => {
          start.current = null
        }}
        onTouchEnd={(event) => {
          if (!start.current) return
          const touch = event.changedTouches[0]!
          const dx = touch.clientX - start.current.x
          const dy = touch.clientY - start.current.y
          start.current = null
          if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) select(step + (dx < 0 ? 1 : -1))
        }}
      >
        <div className={s.steps}>
          {story.map((item, index) => (
            <button key={index} aria-pressed={index === step} onClick={() => select(index)}>
              <span className={s.number} aria-hidden="true">
                0{index + 1}
              </span>
              <span>{item[zh ? 1 : 0]}</span>
              {step === index && (
                <>
                  <span className={s.description}>{item[zh ? 3 : 2]}</span>
                  <span
                    className={s.progress}
                    style={{ animationDuration: ['4s', '6s', '5s'][index] }}
                    key={round}
                    onAnimationEnd={() => select(step + 1)}
                  />
                </>
              )}
            </button>
          ))}
        </div>
        {ready ? <Encounter key={round} zh={zh} step={step} /> : <div className={s.scene} />}
        <p className={s.caption}>{story[step]![zh ? 3 : 2]}</p>
      </div>
      <div className={s.controls}>
        <button
          aria-label={paused ? (zh ? '继续播放' : 'Resume') : zh ? '暂停播放' : 'Pause'}
          onClick={() => setPaused(!paused)}
        >
          <svg viewBox="0 0 16 16">
            <path d={paused ? 'M3 1v14l11-7z' : 'M3 2h4v12H3zm7 0h4v12h-4z'} />
          </svg>
        </button>
        <button
          aria-label={zh ? '重新播放' : 'Replay'}
          onClick={() => {
            select(0, false)
            setPaused(false)
          }}
        >
          <svg viewBox="0 0 16 16">
            <path d="M1 1h2v3h1V3h2V2h6v2h2v2h1v6h-2v2h-2v1H6v-2H4v-2H3V9h2v2h2v2h4v-2h2V7h-1V5h-2V4H7v1H5v1h2v2H1z" />
          </svg>
        </button>
      </div>
      <Down to="secrets" label={zh ? '前往动物的小秘密' : 'Go to Animal Secrets'} />
    </div>
  )
}
