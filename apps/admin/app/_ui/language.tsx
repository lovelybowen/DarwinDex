import { useDisclosure } from './disclosure'
import css from './language.module.css'

export function Language({
  zh,
  choose,
  closeAccount,
}: {
  zh: boolean
  choose: (zh: boolean) => void
  closeAccount?: () => void
}) {
  const { root, trigger, open, toggle, close, onBlur, onKeyDown } = useDisclosure<HTMLDivElement>()
  const label = zh ? '语言' : 'Language'
  return (
    <div
      className={closeAccount ? css.inline : css.floating}
      ref={root}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={label}
        aria-expanded={open}
        title={label}
        onClick={toggle}
      >
        <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M6 0h8v2h3v2h1v2h2v8h-2v2h-1v2h-3v2H6v-2H3v-2H2v-2H0V6h2V4h1V2h3zM6 2v2H4v2H2v3h4V5h1V2zm3 0v3H8v4h4V5h-1V2zm4 0v3h1v4h4V6h-2V4h-2V2zM2 11v3h2v2h2v2h1v-3H6v-4zm6 0v4h1v3h2v-3h1v-4zm6 0v4h-1v3h1v-2h2v-2h2v-3z"
          />
        </svg>
        {closeAccount && (
          <>
            {label}
            <svg width="8" height="12" fill="currentColor" aria-hidden>
              <path d="M0 0h2v2h2v2h2v4H4v2H2v2H0V8h2V4H0z" />
            </svg>
          </>
        )}
      </button>
      {open && (
        <div className={css.choices}>
          {(['en', 'zh-CN'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              lang={lang}
              aria-pressed={zh === (lang === 'zh-CN')}
              onClick={() => {
                choose(lang === 'zh-CN')
                ;(closeAccount ?? close)()
              }}
            >
              {lang === 'en' ? 'English' : '简体中文'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
