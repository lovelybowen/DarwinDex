import type { WorkspaceProps } from './workspace-nav'
import ui from './workspace.module.css'

type Language = 'en' | 'zh'
type Props = {
  t: WorkspaceProps['t']
  label?: string
  value: Language
  onChange: (value: Language) => void
  disabled?: boolean
}

export function ContentLanguage({ t, label, value, onChange, disabled }: Props) {
  return (
    <div className={ui.segments} role="group" aria-label={label ?? t('Content language', '资料语言')}>
      {(['en', 'zh'] as const).map((code) => (
        <button
          type="button"
          key={code}
          aria-pressed={value === code}
          disabled={disabled}
          onClick={() => onChange(code)}
        >
          {code === 'en' ? 'English' : t('Simplified Chinese', '简体中文')}
        </button>
      ))}
    </div>
  )
}
