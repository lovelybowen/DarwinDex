import type { Receipt } from './collection-client'
import { Handheld } from '../../_ui/handheld'
import { rarity, useAsset, useCollectedAccess } from '../cards'
import { Icon } from '../../_ui/icon'
import { StatusDisplay } from '../../_ui/navigation'
import s from './collection-saved.module.css'

export function CollectionSaved({
  english,
  playerId,
  cardId,
  signIn,
  receipt,
  art,
  done,
}: {
  english: boolean
  playerId: string
  cardId: string
  signIn: () => void
  receipt: Receipt
  art: Blob
  done: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const { dailyXp, firstXp, level, levelUp, progress, openSpecies, collectedSpecies } = receipt
  const first = receipt.firstDiscovery
  const name = receipt.commonName[english ? 'en' : 'zh']
  const tier = rarity(receipt.rarity, english)
  const src = useAsset(art)
  useCollectedAccess(playerId, cardId, done, signIn)
  const target = receipt.nextLevelXp
  const next = tr('升至 ' + level + '\u00a0级！', 'LEVEL ' + level + '!')
  return (
    <Handheld
      english={english}
      title={first ? tr('首次发现', 'FIRST DISCOVERY') : tr('升级', 'LEVEL UP')}
      secondary={
        <nav className={s.nav}>
          <StatusDisplay>
            {tr('我的图鉴', 'MY DEX')}
            <strong>
              <Icon name="paw" />
              {openSpecies ? collectedSpecies + '/' + openSpecies : '—'}
            </strong>
          </StatusDisplay>
        </nav>
      }
      primary={
        <button type="button" data-key="main" onClick={done}>
          <Icon name="check" />
          <span className={s.continue}>{tr('继续', 'CONTINUE')}</span>
        </button>
      }
    >
      <section className={s.congrats} role="status">
        <h1>{first ? tr('发现新物种！', 'NEW SPECIES!') : next}</h1>
        <div className={s.prize}>
          <img src={src} alt={name} />
          {[
            [0, 15],
            [95, 65],
            [90, 5],
            [2, 86],
          ].map(([left, top]) => (
            <svg key={left} style={{ left: left + '%', top: top + '%' }} viewBox="0 0 20 20" aria-hidden>
              <path fill="currentColor" d="M8 1h4v5h2v2h5v4h-5v2h-2v5H8v-5H6v-2H1V8h5V6h2z" />
            </svg>
          ))}
        </div>
        <h2>{name}</h2>
        <span className={s.tier} style={{ backgroundColor: tier.backgroundColor }}>
          {tier.label}
        </span>
        <div className={s.reward}>+{dailyXp + firstXp} XP</div>
        <p>
          {first
            ? tr(
                '今日首次 ' + dailyXp + '\u00a0XP + 首次发现 ' + firstXp + '\u00a0XP',
                dailyXp + '\u00a0XP today + ' + firstXp + '\u00a0XP first discovery',
              )
            : dailyXp > 0
              ? tr('今日首次入鉴该物种 · 已在图鉴中', 'First today · Already in your Dex')
              : tr('已在图鉴中', 'Already in your Dex')}
        </p>
        {first && levelUp && <b className={s.upgrade}>{next}</b>}
        <div className={s.progress}>
          <div>
            <span>LV. {level}</span>
            <span>
              {progress} / {target} XP
            </span>
          </div>
          <div className={s.track}>
            <div style={{ width: (100 * progress) / target + '%' }} />
          </div>
        </div>
      </section>
    </Handheld>
  )
}
