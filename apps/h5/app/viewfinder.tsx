const paths = {
  spark: 'M8 1h4v4h2v3h5v4h-5v3h-2v4H8v-4H6v-3H1V8h5V5h2z',
  gem: 'M4 2h12v2h2v3h2v2h-2v2h-2v2h-2v2h-2v3H8v-3H6v-2H4v-2H2V9H0V7h2V4h2zM7 5v2H5v2h2v2h2v2h2v-2h2V9h2V7h-2V5z',
  warning: 'M8 1h4v3h2v3h2v4h2v3h2v4H0v-4h2v-3h2V7h2V4h2zM9 6h2v6H9zM9 14h2v2H9z',
  profile: 'M7 1h6v2h2v6h-2v2H7V9H5V3h2zM4 12h12v2h2v5H2v-5h2z',
  filter: 'M1 4h4V2h3v2h11v2H8v2H5V6H1zM1 10h11V8h3v2h4v2h-4v2h-3v-2H1zM1 16h6v-2h3v2h9v2h-9v2H7v-2H1z',
  grid: 'M1 1h8v8H1zM11 1h8v8h-8zM1 11h8v8H1zM11 11h8v8h-8z',
  share: 'M13 1h6v6h-6V6h-2v2H8v4h3v2h2v-1h6v6h-6v-2h-3v-2H7v-2H1V7h6V5h3V3h3z',
  paw: 'M1 7h3v5H1zM5 2h4v6H5zM11 2h4v6h-4zM16 7h3v5h-3zM7 10h6v2h2v2h2v4h-4v-1H7v1H3v-4h2v-2h2z',
  camera: 'M1 5h5V3h8v2h5v12H1zM4 8v6h12V8zM8 9h4v4H8z',
  book: 'M3 2h14v16H3zM6 4v12h9V4zM8 7h5v2H8z',
  check: 'M2 10h3v2h2v2h2v-3h2V8h2V5h2V3h3v4h-2v3h-2v3h-2v3h-2v2H6v-2H4v-2H2z',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden width="24" height="24" viewBox="0 0 20 20">
      <path fill="currentColor" fillRule="evenodd" d={paths[name]} />
    </svg>
  )
}

// Original pixel artwork for the idle viewfinder. Never used as a photograph.
export function Viewfinder() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden shapeRendering="crispEdges">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--speaker)" />
          <stop offset=".5" stopColor="var(--info)" />
          <stop offset=".8" stopColor="var(--speech)" />
        </linearGradient>
        <path id="pine" d="M0 0l-6 12h3l-7 11h6l-9 13h10v10h6V36h10L4 23h6L3 12h3Z" />
        <path id="grass" d="M0 0h2v2h2v-5h2v5h2v-3h2v3h-2v2H2V2H0Z" />
      </defs>
      <rect width="120" height="120" fill="url(#sky)" />
      <circle cx="88" cy="33" r="12" fill="var(--speech)" />
      <path
        fill="var(--ink)"
        opacity=".6"
        d="M0 33h12v-3h8v-4h13v4h6v2h10v3H0ZM69 39h30v-4h14v-3h7v9H69z"
      />
      <path
        fill="var(--speaker)"
        opacity=".55"
        d="M0 52l16-12 14 14 22-19 21 20 8-5 15 11 24-19v50H0z"
      />
      <path fill="var(--muted)" d="M40 46l12-11 12 12-9-4-3 3-4-4z" />
      <g fill="var(--surface)" opacity=".7">
        {[0, 12, 29, 37, 74, 89, 104, 118].map((x) => (
          <use key={x} href="#pine" x={x} y={45 + (x % 13)} />
        ))}
      </g>
      <path fill="var(--on-primary)" d="M0 59l47 23 73-17v55H0z" />
      <g fill="var(--canvas)">
        <use href="#pine" transform="translate(8 14) scale(2)" />
        <use href="#pine" transform="translate(113 18) scale(1.8)" />
      </g>
      <path fill="var(--primary-bottom)" d="M0 90h18v-4h23v-3h47v4h17v4h15v29H0z" />
      <path fill="var(--on-primary)" opacity=".6" d="M0 92l37 6 30-3 53-4v29H0z" />
      <g transform="translate(36 42)" stroke="var(--edge)" strokeWidth="2" strokeLinejoin="round">
        <path fill="var(--gold)" d="M28 49h17v-4h5V33h5v-5h6v9h2v13h-5v5H29z" />
        <path fill="var(--speech)" d="M50 37v-4h5v-5h6v9h-3v3h-4v-3z" />
        <path fill="var(--gold)" d="M14 29h22v4h4v10h3v11H8v-9h3V35h3z" />
        <path fill="var(--speech)" d="M16 32h17v8h-4v5h-4v4h-3v-5h-3v-5h-3z" />
        <path
          fill="var(--gold)"
          d="M4 1h4v3h4v4h4v4h16V8h4V4h4V1h4v20h3v6h-4v4h-8v3h-6v3H19v-3h-6v-3H5v-4H1v-6h3z"
        />
        <path
          fill="var(--edge)"
          stroke="none"
          d="M7 7l7 8H7zM41 7v8h-7zM12 20h4v5h-4zM32 20h4v5h-4zM15 48h2v6h-2zM31 48h2v6h-2z"
        />
        <path
          fill="var(--speech)"
          stroke="none"
          d="M5 25h8v2h7v-3h8v3h7v-2h8v3h-9v2h-6v4h-8v-4h-6v-2H5z"
        />
        <path fill="var(--edge)" stroke="none" d="M21 27h6v3h-6z" />
      </g>
      <g fill="var(--primary-top)">
        {[4, 20, 34, 72, 100, 111].map((x) => (
          <use key={x} href="#grass" x={x} y={95 + (x % 12)} />
        ))}
      </g>
      <path fill="var(--canvas)" d="M0 93l16 15 18-3 12 8 30-4 10-5 15 3 19-12v25H0z" />
      <path fill="none" stroke="var(--ink)" d="M30 49V37h12m36 0h12v12M30 82v12h12m36 0h12V82" />
    </svg>
  )
}
