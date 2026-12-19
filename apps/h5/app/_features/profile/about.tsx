import { catSrc } from '../../_ui/animal-art'
import { Handheld } from '../../_ui/handheld'
import s from './profile.module.css'
import a from './about.module.css'

type Text = (zh: string, en: string) => string

export function Documents({ tr, about = false }: { tr: Text; about?: boolean }) {
  const source = about ? 'about' : 'settings'
  const links = [
    ['privacy', tr('隐私政策', 'Privacy Policy')],
    ['terms', tr('用户协议', 'Terms of Use')],
  ]
  if (about) links.unshift(['credits', tr('来源与署名', 'Credits & Attribution')])
  return links.map(([path, title]) => (
    <a
      key={path}
      href={'https://www.darwindex.app/' + path + '#' + source}
      target="_blank"
      rel="noopener noreferrer"
      className={s.row + ' ' + a.link}
      onClick={(e) => e.currentTarget.focus({ preventScroll: true })}
    >
      {title}
      <span aria-hidden="true" />
    </a>
  ))
}

export function About({ english, tr, back }: { english: boolean; tr: Text; back: () => void }) {
  return (
    <Handheld
      english={english}
      title={tr('关于', 'ABOUT')}
      primary={
        <button type="button" data-key="neutral" onClick={back}>
          {tr('返回个人资料', 'BACK TO PROFILE')}
        </button>
      }
    >
      <div className={a.about}>
        <img className={a.cat} src={catSrc} alt="" />
        <img className={a.brand} src="/brand.svg" alt="DarwinDex" />
        <p>{tr('发现真实动物，建立你的像素图鉴。', 'Discover real animals. Build your pixel Dex.')}</p>
        <div className={s.panel}>
          <Documents tr={tr} about />
        </div>
        <small>{tr('版本 1.0 · 仅限成年人', 'Version 1.0 · For adults')}</small>
        <small>
          {tr(
            '物种识别结果仅供参考。游戏评分表示收集难度，与物种保护等级无关。',
            'Species identifications are estimates. Game ratings describe collection difficulty, not conservation status.',
          )}
        </small>
      </div>
    </Handheld>
  )
}
