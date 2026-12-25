import type { ReactNode } from 'react'
import s from './reader.module.css'

const reading = [
  ['水豚', 'Capybara', 'Hydrochoerus hydrochaeris', 'Kathryn Frens', '/capybara-card.webp'],
  ['绿头鸭', 'Mallard', 'Anas platyrhynchos', 'Dave Rogers', '/samples/mallard.webp'],
  ['穴兔', 'European rabbit', 'Oryctolagus cuniculus', 'Ati Tislerics', '/samples/rabbit.webp'],
  ['普通翠鸟', 'Common kingfisher', 'Alcedo atthis', 'Ryan Gardner', '/samples/kingfisher.webp'],
  ['赤狐', 'Red fox', 'Vulpes vulpes', 'David L. Fox', '/samples/fox.webp'],
] as const

const specimens = [
  { sample: 'DarwinDex 0123', style: s.pixel },
  { sample: 'Discover the wild. 0123', style: s.latin },
  { sample: '探索自然，收藏动物。', style: s.chinese },
]

export type License = { name: string; text: string }

function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  )
}

export function Credits({ part, zh, licenses }: { part: number; zh: boolean; licenses: License[] }) {
  if (part === 0)
    return (
      <ul className={s.source}>
        {reading.map(([chinese, english, latin, author, image]) => (
          <li key={latin}>
            <a
              href={`https://animaldiversity.org/accounts/${latin.replace(' ', '_')}/`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className={s.thumb} aria-hidden="true">
                <img
                  loading="lazy"
                  src={image}
                  alt=""
                  className={image.startsWith('/samples/') ? s.crop : undefined}
                />
              </span>
              <span>
                <b>{zh ? chinese : english}</b>
                <i lang="la">{latin}</i>
                <span>{author}</span>
              </span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    )
  if (part === 1)
    return (
      <div className={s.references}>
        <Source href="https://www.naturalearthdata.com/about/terms-of-use/">
          {zh ? 'Natural Earth 使用条款' : 'Natural Earth terms of use'}
        </Source>
        <Source href="https://animaldiversity.org/accounts/Felis_catus/">
          Animal Diversity Web · {zh ? '家猫' : 'Felis catus'}
        </Source>
      </div>
    )
  if (part !== 3) return null
  return (
    <>
      <p>
        {zh
          ? '英文像素标题使用 Press Start 2P，英文界面文字使用 VT323。中文像素字体 FieldPixel 是以下字体的字符子集：'
          : 'Press Start 2P is used for pixel headings and VT323 for English interface text. The Chinese pixel font FieldPixel is a subset of '}
        <Source href="https://unifoundry.com/unifont/">GNU Unifont</Source> 16.0.04 (Roman Czyborra, Paul
        Hardy et al.).
      </p>
      <p>
        {zh
          ? '三款字体均采用以下许可。展开字体名称可查看作者署名、版权声明和英文许可全文。'
          : 'Expand a font to see its credits, copyright notice and full license under the '}
        <Source href="https://openfontlicense.org/open-font-license-official-text/">
          SIL Open Font License 1.1
        </Source>
      </p>
      {licenses.map(({ name, text }, i) => (
        <details key={name}>
          <summary>
            <span className={s.face}>
              {name}
              <span aria-hidden="true" className={specimens[i]!.style}>
                {specimens[i]!.sample}
              </span>
            </span>
            <span className={s.license}>OFL 1.1</span>
          </summary>
          <pre lang="en">{text}</pre>
          <button
            onClick={(e) => {
              const details = e.currentTarget.closest('details')!
              details.open = false
              const title = details.querySelector('summary')!
              title.focus({ preventScroll: true })
              title.scrollIntoView()
            }}
          >
            {zh ? '收起' : 'Collapse'} {name}
          </button>
        </details>
      ))}
    </>
  )
}
