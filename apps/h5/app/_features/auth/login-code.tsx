import { useEffect, useRef } from 'react'
import { editCode } from './edit-code'
import s from './login-code.module.css'

type Props = {
  english: boolean
  disabled: boolean
  invalid: boolean
  digits: string[]
  onEdit: (digits: string[]) => void
}

export function LoginCode({ english, disabled, invalid, digits, onEdit }: Props) {
  const fields = useRef<(HTMLInputElement | null)[]>([])

  function focus(index: number) {
    const field = fields.current[index]
    field?.focus()
    field?.select()
  }

  useEffect(() => {
    if (!disabled) focus(0)
  }, [disabled])

  function edit(index: number, text: string) {
    if (disabled) return
    const result = editCode(digits, index, text)
    if (!result) return
    const { next, cursor } = result
    if (cursor !== -1) focus(cursor)
    onEdit(next)
  }

  return (
    <div className={s.slots} role="group" aria-labelledby="code-title" aria-describedby="code-hint">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            fields.current[i] = el
          }}
          aria-label={english ? `Digit ${i + 1} of 6` : `验证码第${i + 1}位`}
          aria-invalid={invalid}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          inputMode="numeric"
          enterKeyHint={i === 5 ? 'done' : 'next'}
          value={digit}
          disabled={disabled}
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
          onPaste={(e) => {
            e.preventDefault()
            const text = e.clipboardData.getData('text')
            if (text) edit(i, text)
          }}
          onChange={(e) => {
            const input = e.nativeEvent as InputEvent
            const value = e.currentTarget.value
            edit(i, digit && value.length === 2 && input.data?.length === 1 ? input.data : value)
          }}
          onKeyDown={(e) => {
            // The footer can resend a code. Never trigger it with the keyboard's Done key.
            if (e.key === 'Enter') return e.preventDefault()
            if (e.key === 'Backspace' && !digit && i > 0) {
              e.preventDefault()
              edit(i - 1, '')
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              focus(i + (e.key === 'ArrowLeft' ? -1 : 1))
            }
          }}
        />
      ))}
    </div>
  )
}
