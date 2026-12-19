import { useState } from 'react'
import { cats } from './cards.data'
import s from './discovery.module.css'

const clues = [
  {
    path: 'M4 68L30 51 17 14Q36 20 54 43Q66 20 78 34L97 40 79 44Q77 65 51 70L21 82 31 66Z',
    en: 'Watch the flowers. Look for a tiny visitor that hovers in place, its wings moving in a blur.',
    zh: '看看花丛间。谁能停在半空，翅膀快得让人看不清？',
  },
  {
    path: 'M3 46Q25 12 67 36L93 20 87 46 94 70 67 56Q28 82 3 46ZM21 46a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    en: 'Look just below the surface of a pond. Watch for a tail sweeping from side to side.',
    zh: '仔细看池塘水面下方，找找左右摆动的尾巴。',
  },
  {
    path: 'M46 43Q23 6 6 15Q0 50 29 54Q7 63 29 83Q40 87 47 62L50 85 53 62Q61 89 76 80Q94 62 71 54Q102 50 94 15Q75 6 54 43V31L65 19 62 17 50 30 38 17 35 19 46 31Z',
    en: 'Look among the flowers for two pairs of wings. When they open, look for matching patterns on both sides.',
    zh: '寻找花间两对翅膀，展开时留意两侧相似的花纹。',
  },
] as const

const tiles = [
  [clues[1].path, 'UNCOMMON', '不常见'],
  [clues[2].path, 'COMMON', '普通'],
  [clues[0].path, 'RARE', '稀有'],
  [
    'M25 55Q9 33 7 51L10 57Q20 54 17 65L10 83H24L34 65 57 66 59 83H70L73 55 94 48 91 39 80 37 71 24 66 11 52 45Z',
    'COMMON',
    '普通',
  ],
  [
    'M13 58Q12 24 45 22Q73 20 80 55L85 46Q92 39 97 51L92 61H80L74 75 63 73 60 65H35L31 77H20L21 64 5 61Z',
    'UNCOMMON',
    '不常见',
  ],
] as const

function Silhouette({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path fillRule="evenodd" d={path} />
    </svg>
  )
}

export function Discovery({ zh }: { zh: boolean }) {
  const [clue, setClue] = useState<(typeof clues)[number]>(clues[0])
  return (
    <>
      <section className={s.progress}>
        <small>{zh ? '我的图鉴' : 'YOUR DEX'}</small>
        <h2>
          {zh ? '三张收藏卡，' : 'Three cards.'}
          <br />
          {zh ? '一个图鉴格。' : 'One spot in your Dex.'}
        </h2>
        <p>
          {zh
            ? '新物种入鉴后点亮一格。同一天再遇到两只家猫？三张都能收藏，当天只结算一次经验。'
            : 'Save a new species to light up its tile. Meet two more cats on the same day? Keep all three cards and earn XP once.'}
        </p>
        <div className={s.tiles}>
          <div>
            <img src={cats[2].art} alt="" />
            <b>×3</b>
            {zh ? '家猫' : 'Domestic Cat'}
            <span>{zh ? '普通' : 'COMMON'}</span>
          </div>
          {tiles.map(([path, en, cn]) => (
            <div key={path}>
              <Silhouette path={path} />
              ???
              <span data-tier={en}>{zh ? cn : en}</span>
            </div>
          ))}
        </div>
        <div className={s.stats}>
          <div>
            <b>LV.1</b>
            <span>60 / 100 XP</span>
          </div>
          <div>
            <span>{zh ? '普通 +10 XP' : 'Common +10 XP'}</span>
            <strong>{zh ? '首次发现 +50 XP' : 'First find +50 XP'}</strong>
          </div>
        </div>
        <p className={s.streak}>
          <svg width="29" viewBox="0 0 20 22" aria-hidden="true">
            <path
              fill="var(--brand-orange)"
              d="M7 0h3v2h3v3h2v5h2V6h1v3h2v8h-2v2h-3v2H5v-2H2v-2H0v-6h2V8h2v4h2V9h2V4H7z"
            />
            <path fill="var(--gold)" d="M9 10h3v4h2v2h1v3h-2v2H7v-2H5v-3h2v-2h2z" />
          </svg>
          {zh
            ? '第 1 天 · 明天也收藏一张，保持连续探索。'
            : 'Day 1 · Save a card tomorrow to keep your streak going.'}
        </p>
      </section>
      <section className={s.guide}>
        <div className={s.talk}>
          <img src="/lin.webp" alt="" />
          <small>{zh ? '认识林博士' : 'MEET DR. LIN'}</small>
          <h2>{zh ? '猜猜下一位是谁？' : 'Can you spot the next one?'}</h2>
          <p aria-live="polite">“{zh ? clue.zh : clue.en}”</p>
        </div>
        <div className={s.choices}>
          <span>{zh ? '选择剪影，获取线索' : 'Pick a silhouette for a clue'}</span>
          {clues.map((entry, i) => (
            <button
              key={entry.path}
              aria-label={`${zh ? '线索' : 'Clue'} ${i + 1}`}
              aria-pressed={entry === clue}
              onClick={() => setClue(entry)}
            >
              <Silhouette path={entry.path} />
              ???
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
