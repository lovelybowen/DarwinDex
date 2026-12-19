import type { ReactNode } from 'react'
import type { ScannerState, ScanOutcome } from './scan-client'
import { Handheld } from '../../_ui/handheld'
import { Icon } from '../../_ui/icon'
import form from '../../_ui/form.module.css'
import s from './scan-result.module.css'

function message(outcome: ScanOutcome, english: boolean) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const name = outcome.species?.commonName?.[english ? 'en' : 'zh'] ?? outcome.species?.scientificName
  switch (outcome.reason) {
    case 'no_animal':
      return [
        tr('未发现动物', 'No animal found'),
        tr('试着把一只动物放在画面中央。', 'Try framing one animal in the center.'),
      ]
    case 'unclear':
    case 'ambiguous':
      return [
        tr('无法确认主体', 'Hard to tell'),
        tr(
          '靠近一点，拿稳手机，试着只对准一只动物。',
          'Move closer, hold your phone steady and focus on one animal.',
        ),
      ]
    case 'outside':
      return [
        tr('图鉴暂未收录', 'Not in the Dex yet'),
        name
          ? tr(
              '认出了' + name + '，但图鉴暂未收录这个物种。',
              'We recognized ' + name + ', but this species isn’t available to collect yet.',
            )
          : tr('图鉴暂未收录这个物种。', 'This species isn’t available to collect yet.'),
      ]
    case 'failed':
      return [
        tr('未能生成卡片', 'Card creation failed'),
        outcome.settlement === 'carryover'
          ? tr(
              '本次扫描未能完成，已在确认当天补发一次。',
              'We couldn’t finish this scan. We added one scan to your balance on the day we confirmed the failure.',
            )
          : tr(
              '本次扫描未能完成，已返还一次扫描机会。',
              'We couldn’t finish this scan. The scan has been returned to your balance.',
            ),
      ]
    case 'paused':
      return [
        tr('收集已暂停', 'Collection paused'),
        tr(
          (name ?? '这个物种') + '已暂停收集。已有卡片不受影响。',
          (name ?? 'This species') + ' is temporarily unavailable. Your existing cards are safe.',
        ),
      ]
  }
}

export function ScanResult({
  english,
  outcome,
  state,
  navigation,
  again,
}: {
  english: boolean
  outcome: ScanOutcome
  state: ScannerState
  navigation: ReactNode
  again: () => void
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const [heading, description] = message(outcome, english)
  const { species, settlement } = outcome
  const common = species?.commonName?.[english ? 'en' : 'zh']
  return (
    <Handheld
      english={english}
      title={tr('扫描结果', 'SCAN RESULT')}
      secondary={navigation}
      primary={
        <button type="button" data-key="main" onClick={again}>
          <Icon name="camera" />
          {tr('再次扫描', 'SCAN AGAIN')}
        </button>
      }
    >
      <div className={form.form}>
        <div className={form.spot + ' ' + s.spot} data-reason={outcome.reason}>
          <Icon name={outcome.reason === 'failed' ? 'warning' : 'camera'} />
          <h1>{heading}</h1>
          <p>{description}</p>
        </div>
        {species && (
          <section className={form.box}>
            {common && <h2 className={s.name}>{common}</h2>}
            <i className={s.latin}>{species.scientificName}</i>
          </section>
        )}
        <div className={form.box}>
          <div className={s.row}>
            {tr('卡片', 'Card')}
            <span>{tr('未入鉴', 'Not collected')}</span>
          </div>
          <div className={s.row}>
            {tr('次数', 'Scans')}
            <span>
              {settlement === 'used'
                ? tr('已使用 1\u00a0次', '1 used')
                : settlement === 'returned'
                  ? tr('已返还 1\u00a0次', '1 returned')
                  : tr('已补发至确认日 1\u00a0次', '1 added on the confirmation day')}
            </span>
          </div>
        </div>
        <div className={s.hint}>
          {state.restriction === 'exhausted'
            ? tr(
                '今日次数已用尽。点击再次扫描查看今日总结。',
                'No scans left. Scan Again opens today’s summary.',
              )
            : state.restriction
              ? tr(
                  '点击再次扫描查看平台限制，个人次数不变。',
                  'Scan Again shows the platform restriction. No new scan will be sent.',
                )
              : tr(
                  '再次扫描只会打开相机。点击扫描才会拍照。',
                  'Scan Again opens your camera. It won’t take a photo until you tap SCAN.',
                )}
        </div>
      </div>
    </Handheld>
  )
}
