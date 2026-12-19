import s from './pending-card.module.css'

export function Countdown({ left, english }: { left: number; english: boolean }) {
  const clock = [Math.floor(left / 60), left % 60].map((n) => String(n).padStart(2, '0')).join(':')
  return (
    <div className={s.countdown}>
      {left
        ? english
          ? 'Auto-save to Dex in ' + clock
          : '自动入鉴倒计时 ' + clock
        : english
          ? 'Checking collection…'
          : '正在核对入鉴结果…'}
    </div>
  )
}
