import { privacyPolicy } from '@darwindex/ui/privacy'
import { termsOfUse } from '@darwindex/ui/terms'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import s from './sign-in.module.css'

type Translate = (zh: string, en: string) => string

type PolicyProps = { tr: Translate; privacyOnly?: boolean; children?: ReactNode }

export function Policy({ tr, privacyOnly = false, children }: PolicyProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLAnchorElement | null>(null)
  const outside = useRef(false)
  const reading = useRef<HTMLDivElement>(null)
  const [documentName, setDocumentName] = useState('')
  useEffect(() => {
    function update() {
      const hash = location.hash
      setDocumentName(hash === '#privacy' || (!privacyOnly && hash === '#terms') ? hash : '')
    }
    update()
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [privacyOnly])
  useEffect(() => {
    const panel = dialog.current!
    if (documentName) {
      panel.showModal()
      panel.scrollTop = 0
      if (reading.current) reading.current.scrollTop = 0
    } else if (panel.open) {
      panel.close()
      trigger.current?.focus({ preventScroll: true })
    }
  }, [documentName])
  function close() {
    if (trigger.current) history.back()
    else {
      history.replaceState(history.state, '', location.pathname + location.search)
      setDocumentName('')
    }
  }
  const privacy = documentName === '#privacy'
  const sections = (privacy ? privacyPolicy : termsOfUse).sections.map(({ title, paragraphs }) => [
    tr(title[1], title[0]),
    ...paragraphs.map(([en, zh]) => tr(zh, en)),
  ])
  const link = (href: string, title: string) => (
    <a href={href} onClick={(e) => (trigger.current = e.currentTarget)}>
      {title}
    </a>
  )
  const privacyLink = link('#privacy', tr(children ? '《隐私政策》' : '隐私政策', 'Privacy Policy'))
  const termsLink = link('#terms', tr(children ? '《用户协议》' : '用户协议', 'Terms of Use'))
  return (
    <>
      {children ? (
        <div className={s.agreement}>
          {children}
          <span id="consent-copy">
            <label htmlFor="consent">{tr('我已阅读并同意', 'I agree to the ')}</label>
            {privacyLink}
            {tr('和', ' and ')}
            <span className={s.lastTerm}>
              {termsLink}
              {tr('。', '.')}
            </span>
          </span>
        </div>
      ) : (
        <nav className={s.policies}>
          {privacyLink}
          {!privacyOnly && (
            <>
              <i aria-hidden />
              {termsLink}
            </>
          )}
        </nav>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="policy-title"
        className={s.legal}
        onPointerDown={(e) => {
          outside.current = e.target === e.currentTarget
        }}
        onClick={(e) => {
          if (outside.current && e.target === e.currentTarget) close()
          outside.current = false
        }}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        {documentName && (
          <>
            <div className={s.legalTitle}>
              <h1 id="policy-title">
                {privacy ? tr('隐私政策', 'Privacy Policy') : tr('用户协议', 'Terms of Use')}
              </h1>
            </div>
            <div className={s.reading} tabIndex={0} ref={reading}>
              {sections.map(([heading, ...paragraphs]) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  {paragraphs.map((copy, index) => (
                    <p key={index}>{copy}</p>
                  ))}
                </section>
              ))}
            </div>
            <div className={s.legalActions}>
              <button type="button" onClick={close}>
                {tr('关闭', 'Close')}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  )
}

export function Mail() {
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden>
      <path
        fillRule="evenodd"
        d="M2 3H18V4H19V16H18V17H2V16H1V4H2Z
           M3 5H5V7H7V9H9V10H11V9H13V7H15V5H17V8H15V10H13V12H11V13H9V12H7V10H5V8H3Z"
      />
    </svg>
  )
}

export function Lock({ disabled = false }: { disabled?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden data-disabled={disabled}>
      <path fillRule="evenodd" d="M6 1h8v2h2v5h2v11H2V8h2V3h2zM7 4v4h6V4ZM9 11v5h2v-5Z" />
    </svg>
  )
}
