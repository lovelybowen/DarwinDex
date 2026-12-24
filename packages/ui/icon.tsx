const paths = {
  shield: 'M8 1h4v1h3v1h3v8h-1v2h-2v2h-2v2h-2v2H9v-2H7v-2H5v-2H3v-2H2V3h3V2h3zM9 4H7v1H5v5h1v2h2v2h2V4z',
  globe:
    'M6 1h8v2h3v3h2v8h-2v3h-3v2H6v-2H3v-3H1V6h2V3h3zM3 9h3V6h1V4H5v2H3zM8 9h4V6h-1V3H9v3H8zM14 9h3V6h-2V4h-2v2h1zM3 11v3h2v2h2v-2H6v-3zM8 11v3h1v3h2v-3h1v-3zM14 11v3h-1v2h2v-2h2v-3z',
  feedback: 'M3 2h14v2h2v10h-2v2H9v1H7v2H4v-3H3v-2H1V4h2zM5 8v2h2V8zM9 8v2h2V8zM13 8v2h2V8z',
  info: 'M6 1h8v2h3v3h2v8h-2v3h-3v2H6v-2H3v-3H1V6h2V3h3zM9 4h2v2H9zM7 8h4v6h2v2H7v-2h2v-4H7z',
  logout: 'M1 2h10v3H9V4H3v12h6v-1h2v3H1zM12 4h2v2h2v2h2v1h1v2h-1v1h-2v2h-2v2h-2v-3h2v-2H6V9h8V7h-2z',
  pencil: 'M14 1h2v2h2v2h1v2h-2v2l-6-6h3zM10 5l5 5-8 8H2v-5zM4 14v2h2z',
  spark: 'M8 1h4v4h2v3h5v4h-5v3h-2v4H8v-4H6v-3H1V8h5V5h2z',
  gem: 'M4 2h12v2h2v3h2v2h-2v2h-2v2h-2v2h-2v3H8v-3H6v-2H4v-2H2V9H0V7h2V4h2zM7 5v2H5v2h2v2h2v2h2v-2h2V9h2V7h-2V5z',
  warning: 'M8 1h4v3h2v3h2v4h2v3h2v4H0v-4h2v-3h2V7h2V4h2zM9 6h2v6H9zM9 14h2v2H9z',
  profile: 'M7 1h6v2h2v6h-2v2H7V9H5V3h2zM4 12h12v2h2v5H2v-5h2z',
  filter: 'M1 4h4V2h3v2h11v2H8v2H5V6H1zM1 10h11V8h3v2h4v2h-4v2h-3v-2H1zM1 16h6v-2h3v2h9v2h-9v2H7v-2H1z',
  grid: 'M1 1h8v8H1zM11 1h8v8h-8zM1 11h8v8H1zM11 11h8v8h-8z',
  download: 'M8 1h4v7h4v2h-2v2h-2v2H8v-2H6v-2H4V8h4zM2 16h16v3H2z',
  back: 'M8 3h3v2H9v2H7v2h11v2H7v2h2v2h2v2H8v-2H6v-2H4v-2H2V9h2V7h2V5h2z',
  share: 'M13 1h6v6h-6V6h-2v2H8v4h3v2h2v-1h6v6h-6v-2h-3v-2H7v-2H1V7h6V5h3V3h3z',
  paw: 'M1 7h3v5H1zM5 2h4v6H5zM11 2h4v6h-4zM16 7h3v5h-3zM7 10h6v2h2v2h2v4h-4v-1H7v1H3v-4h2v-2h2z',
  camera: 'M1 5h5V3h8v2h5v12H1zM4 8v6h12V8zM8 9h4v4H8z',
  book: 'M3 2h14v16H3zM6 4v12h9V4zM8 7h5v2H8z',
  check: 'M2 10h3v2h2v2h2v-3h2V8h2V5h2V3h3v4h-2v3h-2v3h-2v3h-2v2H6v-2H4v-2H2z',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden width="24" height="24" viewBox="0 0 20 20">
      <path
        shapeRendering={name === 'back' ? 'crispEdges' : undefined}
        fill="currentColor"
        fillRule="evenodd"
        d={paths[name]}
      />
    </svg>
  )
}
