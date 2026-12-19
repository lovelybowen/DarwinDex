import type { ReactNode } from 'react'
import s from './reader.module.css'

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
      <div className={s.source}>
        <img src="/card-art.webp" alt="" />
        <div>
          <b>{zh ? '家猫' : 'Domestic cat'}</b>
          <br />
          <i>Felis catus</i>
          <br />
          <Source href="https://animaldiversity.org/accounts/Felis_catus/">Animal Diversity Web</Source>
        </div>
      </div>
    )
  if (part === 1)
    return <Source href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</Source>
  if (part !== 3) return null
  return (
    <>
      <p>
        {zh
          ? '标题使用 Press Start 2P 项目作者制作的 Press Start 2P，界面文字使用 VT323 项目作者制作的 VT323。FieldPixel 是中文字符子集，取自 '
          : 'Headings use Press Start 2P by the Press Start 2P Project Authors. Interface text uses VT323 by the VT323 Project Authors. FieldPixel is a Chinese subset of '}
        <Source href="https://unifoundry.com/unifont/">GNU Unifont</Source> 16.0.04 (Roman Czyborra, Paul
        Hardy et al.).
      </p>
      <p>
        {zh
          ? '展开各字体可阅读版权声明与英文许可原文。'
          : 'Open each font for its copyright notice and full English license. '}
        <Source href="https://openfontlicense.org/open-font-license-official-text/">
          SIL Open Font License 1.1
        </Source>
      </p>
      {licenses.map(({ name, text }) => (
        <details key={name}>
          <summary>
            {name}
            <span>OFL 1.1</span>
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
