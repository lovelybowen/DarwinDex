import s from './loading.module.css'

type Props = {
  children: string
  placement?: 'page' | 'section'
  className?: string
}

// The toes point up on a 24px grid. Rotate the whole track to travel right.
const tracks = [
  {
    animal: 'cat',
    print:
      'M2 7h3v1h1v5H5v1H2v-1H1V8h1zM7 2h3v1h1v5h-1v1H7V8H6V3h1z' +
      'M14 2h3v1h1v5h-1v1h-3V8h-1V3h1zM19 7h3v1h1v5h-1v1h-3v-1h-1V8h1z' +
      'M9 11h6v1h1v2h2v2h2v5h-2v1h-4v-1h-4v1H6v-1H4v-5h2v-2h2v-2h1z' +
      'M11 13h2v2h2v2h-2v2h-2v-2H9v-2h2z',
    light: 'M7 3h3v1H7zM14 3h3v1h-3zM2 8h2v1H2zM20 8h2v1h-2zM9 12h6v1H9z',
  },
  {
    animal: 'bear',
    print:
      'M1 7h3v5H1zM5 4h3v6H5zM10 2h4v7h-4zM16 4h3v6h-3zM20 7h3v5h-3z' +
      'M3 14h2v-2h4v-1h6v1h4v2h2v4h-2v2h-3v2H8v-2H5v-2H3z',
    light: 'M1 7h2v1H1zM5 4h2v1H5zM10 2h3v1h-3zM16 4h2v1h-2zM20 7h2v1h-2zM6 13h3v1H6zM9 12h6v1H9z',
  },
  {
    animal: 'duck',
    print:
      'M1 5h2v2h2v2h3V7h2V4h1V1h2v3h1v3h2v2h3V7h2V5h2v5h-1v3h-2v2h-3v2h-2v2h-2v3h-2v-3H9v-2H7v-2H4v-2H2v-3H1z',
    light: 'M11 4h2v9h-2zM3 8h2v2H3zM5 10h2v2H5zM19 8h2v2h-2zM17 10h2v2h-2z',
  },
  {
    animal: 'rabbit',
    // A bound leaves two long hind prints ahead of the staggered forepaws.
    print:
      'M4 1h4v2h1v8H8v2H4v-2H3V3h1zM16 1h4v2h1v8h-1v2h-4v-2h-1V3h1z' +
      'M7 15h3v1h1v4h-1v1H7v-1H6v-4h1zM14 17h3v1h1v4h-1v1h-3v-1h-1v-4h1z',
    light: 'M4 3h2v4H4zM16 3h2v4h-2zM7 16h2v1H7zM14 18h2v1h-2z',
  },
]

// Mount only while a request is pending. Callers retain control of actions and cancellation.
export function Loading({ children, placement = 'section', className }: Props) {
  return (
    <div role="status" className={[s.loading, s[placement], className].filter(Boolean).join(' ')}>
      <span className={s.prints} aria-hidden>
        {tracks.map(({ animal, print, light }) => (
          <span key={animal} className={s[animal]}>
            {Array.from({ length: animal === 'rabbit' ? 3 : 5 }, (_, step) => (
              <svg key={step} viewBox="0 0 24 24" shapeRendering="crispEdges">
                <path
                  d={print}
                  fill="var(--brand-orange)"
                  fillRule="evenodd"
                  transform="translate(0 1)"
                />
                <path d={print} fill="var(--brand-gold)" fillRule="evenodd" />
                <path d={light} fill="var(--speech)" />
              </svg>
            ))}
          </span>
        ))}
      </span>
      <span className={placement === 'page' ? s.srOnly : undefined}>{children}</span>
    </div>
  )
}
