type Scene = 'service' | 'offline' | 'missing' | 'broken'

function Pine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        fill="#101c32"
        d="M-2 0v-8h-9v-4h3v-4h3v-1h-3v-4h3v-4h2v-4h2v-4h2v4h2v4h2v4h3v4H5v1h3v4h3v4H2v8z"
      />
      <path fill="#23616b" d="M-1-33h2v7h2v4H0v3h-4v2h-4v-4h3v-4h2v-4h2zM-5-16h4v3h-3v3h-7v-2h3v-4z" />
    </g>
  )
}

function Fox() {
  return (
    <g transform="translate(43 54)">
      <path fill="#101528" d="M0 13h6v3h5V0h4v3h3v3h8V3h3V0h4v9h2v10h-3v3h-3v10H10v-2H5v-3H2v-4H0z" />
      <path fill="#e06732" d="M2 15h4v3h5v3h5v-1h11v9H12v-1H7v-3H4v-4H2z" />
      <path fill="#ffa249" d="M13 2h2v3h3v3h9V5h3V2h1v9h2v7H13zM5 18h5v3h4v4H9v-2H6z" />
      <path
        fill="#fff1c4"
        d="M2 15h4v3h2v2H5v2H4v-2H2zM13 15h5v2h5v-2h6v-2h4v5h-3v2h-4v2h-6v-2h-4v-2h-3zM20 23h5v6h-5z"
      />
      <path fill="#20182a" d="M19 11h2v4h-2zM29 10h2v4h-2zM24 15h3v2h-3zM15 28h3v3h-3zM25 28h3v3h-3z" />
    </g>
  )
}

export function RecoveryScene({ kind }: { kind: Scene }) {
  return (
    <svg viewBox="0 0 160 100" aria-hidden="true" shapeRendering="crispEdges">
      <defs>
        <linearGradient id="dusk" x2="0" y2="1">
          <stop stopColor="#111827" />
          <stop offset=".66" stopColor="#315780" />
          <stop offset="1" stopColor="#f3af78" />
        </linearGradient>
      </defs>
      <path fill="url(#dusk)" d="M0 0h160v78H0z" />
      <path fill="#ffecb2" d="M37 12h8v2h3v3h2v8h-2v3h-3v2h-8v-2h-3v-3h-2v-8h2v-3h3z" />
      <path fill="#243d60" d="M41 11h7v2h3v3h2v8h-2v2h-8v-2h-3v-3h-2v-7h3z" />
      <path
        fill="#a5dafa"
        d="M16 30h2v2h-2zM69 23h2v2h-2zM127 15h2v2h-2zM82 7h1v5h-1zM80 9h5v1h-5zM134 34h2v2h-2zM56 39h2v2h-2z"
      />
      <path
        fill="#263d61"
        d="M0 41h18v6h9v4h14v6h8v-4h9v-6h9v-5h6v-4h9v6h7v5h8v5h20v-6h12v-7h15v-5h16v44H0z"
      />
      <path fill="#1c4353" d="M0 54h20v5h11v4h12v4h25v-4h12v-4h8v4h23v-9h14v-4h35v30H0z" />
      <Pine x={14} y={79} scale={1.5} />
      <Pine x={34} y={75} />
      <Pine x={126} y={77} />
      <Pine x={152} y={80} scale={1.75} />
      <path fill="#225451" d="M0 72h42v3h37v-3h42v-2h39v30H0z" />
      <path fill="#111827" d="M0 80h21v3h14v3h21v3h34v-3h22v-5h22v-4h26v23H0z" />
      <path
        fill="#357869"
        d="M18 75h10v2H18zM40 80h8v2h-8zM74 77h19v2H74zM115 74h10v2h-10zM99 82h9v2h-9z"
      />
      {kind === 'service' && (
        <g>
          <path fill="#0d192c" d="M87 77l13-45h5l13 45h-6l-10-36-10 36zM85 75h35v4H85z" />
          <path
            stroke="#a9c6db"
            strokeWidth="2"
            fill="none"
            d="M90 75l12-43 13 43M95 58l18 14H91l19-14H95l11-9h-7"
          />
          <path fill="#ff7264" d="M99 28h7v7h-7z" />
          <path fill="#fff1bb" d="M101 29h3v3h-3z" />
          <path
            fill="none"
            stroke="#ff9982"
            strokeWidth="2"
            d="M94 24h-3v4h-2v7h2v4h3m17-15h3v4h2v7h-2v4h-3"
          />
        </g>
      )}
      {kind === 'missing' && (
        <g>
          <path fill="#171729" d="M96 77l6-45h6l-6 45z" />
          <path fill="#98603b" d="M98 76l6-43h2l-6 43z" />
          <path
            fill="#f9bb62"
            stroke="#352238"
            strokeWidth="2"
            d="M85 39h27v-4l11 9-11 9v-4H85zM113 55H92v-4l-10 9 10 8v-4h21z"
          />
          <path fill="#683f31" d="M91 43h15v2H91zM94 59h11v2H94z" />
        </g>
      )}
      {(kind === 'offline' || kind === 'broken') && (
        <g>
          <path fill="#17213a" d="M88 42h27v36H88zM91 33h3v10h-3z" />
          <path fill="#ffbc56" d="M90 44h23v31H90z" />
          <path fill="#20344b" d="M92 46h19v16H92zM94 68h7v2h-7zM96 66h3v6h-3zM106 67h4v4h-4z" />
          <path stroke="#ff8575" strokeWidth="2" d="M97 50l9 9m0-9-9 9" />
          {kind === 'offline' ? (
            <path stroke="#96d5ff" fill="none" strokeWidth="3" d="M80 25h5v-3h15v3h5M85 30h4v-2h7v2h4" />
          ) : (
            <g transform="translate(47 37)">
              <path
                fill="#101528"
                d="M2 12h3V6h5V3h5V1h11v3h5v4h3v8h-2v6h-4v4h4v5h4v10H4V30h5v-6H2v-4H0v-5h2z"
              />
              <path fill="#34516b" d="M5 12h3V7h5V5h13v2h4v4h-6V9h-4v3h-6v3H9v4H4v-3h3z" />
              <path fill="#ffbd82" d="M12 15h6v-3h5v-2h2v3h4v3h2v6h-3v3H16v-2h-4v-2H9v-4h3z" />
              <path
                fill="#191e36"
                d="M13 15h8v2h3v-2h8v7h-8v-3h-3v3h-8zM20 24h1v-1h4v1h1v1h-1v-1h-4v1h-1z"
              />
              <path fill="#b3eaff" d="M15 17h5v4h-5zM26 17h5v4h-5z" />
              <path
                fill="#191e36"
                d="M18 19h2v2h-2zM29 19h2v2h-2zM17 13h3v1h2v1h-4v-1h-1zM24 14h2v-1h3v1h-1v1h-4z"
              />
              <path fill="#247779" d="M7 39V29h6v-3h5v3h9v-2h3v6h5v6z" />
              <path fill="#ffbd43" d="M16 27h11v3h-3v4h-3v-3h-5z" />
              <path fill="#182539" d="M10 28h4v11h-4zM27 30h3v9h-3z" />
              <path fill="#accee7" d="M30 37l6-8v-6h3v5h4v-5h3v7h-2v2h-5l-5 7z" />
              <path fill="#ffbd82" d="M30 34h6v5h-6z" />
            </g>
          )}
        </g>
      )}
      {kind !== 'broken' && <Fox />}
      <path
        fill="#fbd369"
        d="M23 65h2v2h-2zM44 60h2v2h-2zM133 61h2v2h-2zM119 81h2v2h-2zM31 86h2v2h-2z"
      />
    </svg>
  )
}
