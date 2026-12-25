import { pages, type Page } from '../_lib/documents'
import { useNearby } from './use-nearby'
import { Contact } from './contact'
import s from './footer.module.css'

type Props = { zh: boolean } & (
  { current: Page; open?: never } | { current?: never; open: number | null }
)

export function Footer({ zh, current, open }: Props) {
  const { ref, ready } = useNearby<HTMLDivElement>()
  const lang = zh ? 1 : 0
  const links = pages.map(({ path, title }) => (
    <a
      key={path}
      id={path}
      href={'/' + path}
      aria-current={current === path ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        if (current) {
          if (path === current) {
            document.querySelector('h1')?.focus({ preventScroll: true })
            window.scrollTo(0, 0)
          } else {
            const source = ['#home', '#about', '#settings'].includes(location.hash) ? location.hash : ''
            location.replace(e.currentTarget.href + source)
          }
        } else {
          history.replaceState({ ...history.state, faq: { open, y: scrollY, link: path } }, '')
          location.assign(e.currentTarget.href + '#home')
        }
      }}
    >
      {title[lang]}
    </a>
  ))
  return (
    <footer id="footer" tabIndex={-1} className={s.footer}>
      <div ref={ref} className={s.dusk} aria-hidden="true">
        {ready && (
          <>
            <i className={s.deer} />
            <i className={s.rabbit} />
            <i className={s.fox} />
            <i className={s.lights} />
          </>
        )}
      </div>
      <nav aria-label={zh ? '政策与署名' : 'Policies and credits'}>
        <div>{links.slice(0, 2)}</div>
        <div>
          {links.slice(2)}
          <Contact zh={zh} icon />
        </div>
      </nav>
      <small>© 2026 DarwinDex. {zh ? '保留所有权利。' : 'All rights reserved.'}</small>
    </footer>
  )
}
