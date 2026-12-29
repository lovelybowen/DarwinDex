import { Input } from '../../_ui/base/input'
import { Info, SlidersHorizontal, Trophy } from 'lucide-react'
import { Button } from '../../_ui/base/button'
import { Switch } from '../../_ui/base/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../_ui/base/tooltip'
import { useState } from 'react'
import css from './budgets.module.css'
import type { Summary, Translate } from './model'

type Rules = Summary['settings']
type NumberField = keyof Rules['rewards'] | 'allowance' | 'levelStep'
const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
const numbers: NumberField[] = ['allowance', ...tiers, 'first', 'levelStep']
const switches = ['registration', 'scanning'] as const

function draftOf(r: Rules) {
  const { common, uncommon, rare, epic, legendary, first } = r.rewards
  return {
    registration: r.registration,
    scanning: r.scanning,
    allowance: String(r.allowance),
    levelStep: String(r.levelStep),
    common: String(common),
    uncommon: String(uncommon),
    rare: String(rare),
    epic: String(epic),
    legendary: String(legendary),
    first: String(first),
  }
}

export function Hint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger aria-label={text} render={<Button variant="ghost" size="icon" />}>
        <Info />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

export function useGameSettings(current: Rules, t: Translate, invalid: boolean) {
  const [draft, setDraft] = useState(() => draftOf(current))
  const labels = {
    registration: t('New registrations', '新用户注册'),
    scanning: t('New scans', '新扫描'),
    allowance: t('Daily free scans per player', '每人每日免费扫描次数'),
    common: t('Common', '普通'),
    uncommon: t('Uncommon', '不常见'),
    rare: t('Rare', '稀有'),
    epic: t('Epic', '史诗'),
    legendary: t('Legendary', '传说'),
    first: t('First discovery bonus', '首次发现额外奖励'),
    levelStep: t('XP to next level', '升级所需经验'),
  }
  const immediate = t('Applies immediately', '立即生效')
  const nextDay = t('Applies on each player’s next game day.', '各账号从下一个游戏日起生效。')
  const newCards = t(
    'New values apply only to newly generated cards.',
    '新奖励只适用于生效后生成的卡片。',
  )
  const keep = t(
    'Next level only. Players keep earned XP and levels.',
    '下次升级生效，保留已有经验和等级。',
  )
  const progression = t('Level progression', '等级经验阶梯')
  const factor = t(' × current level', ' × 当前等级')
  const valid = (key: NumberField) =>
    /^\d+$/.test(draft[key]) &&
    Number(draft[key]) <= 9999 &&
    (key !== 'levelStep' || Number(draft[key]) > 0)
  const settings: Rules = {
    registration: draft.registration,
    scanning: draft.scanning,
    allowance: Number(draft.allowance),
    levelStep: Number(draft.levelStep),
    rewards: {
      common: Number(draft.common),
      uncommon: Number(draft.uncommon),
      rare: Number(draft.rare),
      epic: Number(draft.epic),
      legendary: Number(draft.legendary),
      first: Number(draft.first),
    },
  }
  const onOff = (on: boolean) => (on ? t('On', '开启') : t('Off', '关闭'))
  const timing = {
    new_scans: t('Immediate. Accepted scans continue.', '立即生效，已受理扫描继续。'),
    new_registrations: t('Immediate. Existing players can sign in.', '立即生效，已有账号仍能登录。'),
    next_game_day: nextDay,
    new_cards: newCards,
    next_level: keep,
  }
  const differences = [
    ...switches.map((k) => [
      labels[k],
      onOff(current[k]),
      onOff(draft[k]),
      k === 'scanning' ? timing.new_scans : timing.new_registrations,
    ]),
    ...numbers.map((k) => {
      const suffix = k === 'levelStep' ? factor : k === 'allowance' ? '' : ' XP'
      const before = k === 'levelStep' || k === 'allowance' ? current[k] : current.rewards[k]
      return [
        labels[k],
        before + suffix,
        Number(draft[k]) + suffix,
        k === 'levelStep' ? keep : k === 'allowance' ? nextDay : newCards,
      ]
    }),
  ].filter(([, a, b]) => a !== b)
  function field(k: NumberField) {
    const suffix = k === 'levelStep' ? factor : k === 'allowance' ? '' : 'XP'
    return (
      <label key={k} className={css.tier}>
        {labels[k]}
        <span className={css.number}>
          <Input
            aria-label={labels[k]}
            inputMode="numeric"
            value={draft[k]}
            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
          />
          {suffix && <span>{suffix}</span>}
        </span>
        {invalid && !valid(k) && (
          <span role="alert">
            {k === 'levelStep'
              ? t('Enter a whole number from 1 to 9999.', '请输入 1 到 9999 的整数。')
              : t('Enter a whole number from 0 to 9999.', '请输入 0 到 9999 的整数。')}
          </span>
        )}
      </label>
    )
  }
  const access = (
    <section>
      <div className={css.heading}>
        <h2>
          <SlidersHorizontal size={19} />
          {t('Access & allowances', '准入与额度')}
        </h2>
        <Hint
          text={
            labels.registration +
            ' · ' +
            timing.new_registrations +
            ' ' +
            labels.scanning +
            ' · ' +
            timing.new_scans
          }
        />
      </div>
      <div className={css.fields}>
        {switches.map((k) => (
          <label
            className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 font-medium"
            key={k}
          >
            {labels[k]}
            <Switch
              aria-label={labels[k]}
              checked={draft[k]}
              onCheckedChange={(checked) => setDraft({ ...draft, [k]: checked })}
            />
          </label>
        ))}
      </div>
      <div className={css.rule}>
        {field('allowance')}
        <Hint text={nextDay} />
      </div>
      <div className={css.rule}>
        {field('levelStep')}
        <Hint text={keep} />
      </div>
    </section>
  )
  const rewards = (
    <section>
      <div className={css.heading}>
        <h2>
          <Trophy size={19} />
          {t('XP for the first save of a species each day', '每个游戏日首次入鉴各物种的经验')}
        </h2>
        <Hint text={newCards} />
      </div>
      <div className={css.xp}>
        {tiers.map((k) => field(k))}
        {field('first')}
      </div>
    </section>
  )
  return {
    settings,
    effects: {
      new_registrations: [labels.registration, immediate],
      new_scans: [labels.scanning, immediate],
      next_game_day: [t('Daily scans', '每日次数'), t('Next game day', '下个游戏日')],
      new_cards: ['XP', t('New cards only', '仅新生成的卡片')],
      next_level: [progression, t('Next level', '下次升级')],
    },
    valid: numbers.every(valid),
    differences,
    access,
    rewards,
    reset: (saved: Rules) => setDraft(draftOf(saved)),
  }
}
