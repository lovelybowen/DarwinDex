import s from './demo.module.css'

// The three frames are illustrations. They expose no camera or collection controls.
const silhouettes = [
  '', // The first tile is the newly collected cat.
  'M16 56Q35 24 73 46L94 32V80L73 66Q35 88 16 56',
  'M54 56Q14 6 17 46L36 59Q22 95 54 72H60Q92 95 78 59L97 46Q100 6 60 56L68 29L57 43L46 29Z',
  'M12 48L35 57L15 25L57 51Q66 24 83 39L101 42L81 50Q78 75 48 75L22 88L31 67Z',
  'M22 53L63 50L77 23L91 31L95 49L77 55L73 87H65L58 66H40L34 87H25L27 62L13 46Z',
  'M13 71Q47 4 81 58L94 49L101 62L86 69L80 83H69L65 72H37L33 83H22L18 73Z',
  'M50 52Q12 2 42 17L59 43Q62 4 76 22L66 49Q105 61 70 76L88 87H37Q18 85 19 64L12 57Z',
  'M39 44L20 26L36 51L15 58L36 62L19 88L45 68Q57 95 69 68L95 88L78 62L99 58L78 51L94 26L75 44Q57 12 39 44',
  'M23 62L47 38L67 29L83 43L99 38L88 57L82 74L91 85H65L59 71H41L37 85H13Z',
]

function Screen({ zh }: { zh: boolean }) {
  const common = zh ? '普通' : 'COMMON'
  const uncommon = zh ? '不常见' : 'UNCOMMON'
  const rare = zh ? '稀有' : 'RARE'
  return (
    <svg viewBox="0 0 390 884" className={s.screen}>
      <defs>
        <linearGradient id="top" x2="0" y2="1">
          <stop stopColor="var(--raised)" />
          <stop offset="1" stopColor="var(--surface)" />
        </linearGradient>
        <radialGradient id="tile">
          <stop stopColor="var(--body-copy)" />
          <stop offset="1" stopColor="var(--check-border)" />
        </radialGradient>
        <clipPath id="portrait">
          <circle cx="317" cy="517" r="38" />
        </clipPath>
        <linearGradient id="key" x2="0" y2="1">
          <stop stopColor="var(--primary-top)" />
          <stop offset=".41" stopColor="var(--primary)" />
          <stop offset=".93" stopColor="var(--primary-bottom)" />
        </linearGradient>
      </defs>
      <rect width="390" height="884" fill="var(--surface)" />
      <rect width="390" height="57" fill="url(#top)" />
      <circle stroke="var(--edge)" strokeWidth="2" cx="24" cy="28" r="6" fill="var(--primary-top)" />
      <circle stroke="var(--edge)" strokeWidth="2" cx="366" cy="28" r="6" fill="var(--canvas)" />
      <image href="/tabby.webp" y="57" width="390" height="653" preserveAspectRatio="xMidYMid slice" />
      <g className={s.discover}>
        <text x="195" y="32">
          {zh ? '取景器' : 'SCANNER'}
        </text>
        <path
          d="M16 96V74h22M352 74h22v22M16 672v22h22M352 694h22v-22"
          fill="none"
          stroke="var(--primary-top)"
          strokeWidth="4"
        />
        <path d="M185 390h20M195 380v20" stroke="currentColor" strokeWidth="3" />
        <rect x="29" y="87" width="62" height="43" rx="8" />
        <rect x="315" y="87" width="43" height="43" rx="8" />
        <path d="M329 96h15l-7 11h7l-11 14 2-11h-6z" fill="currentColor" />
        <text x="60" y="116" className={s.body}>
          1.0×
        </text>
        <rect x="56" y="645" width="278" height="33" rx="8" />
        <text x="195" y="667" className={s.body}>
          {zh ? '扫描将拍摄并发送一张照片。' : 'SCAN takes and sends one photo.'}
        </text>
      </g>
      <g className={s.collect}>
        <text x="195" y="32">
          {zh ? '我的图鉴' : 'MY DEX'}
        </text>
        <rect y="57" width="390" height="653" fill="var(--surface)" />
        <g fill="none" stroke="var(--check-border)" strokeWidth="2">
          <rect x="12" y="70" width="178" height="46" rx="8" />
          <rect x="200" y="70" width="178" height="46" rx="8" />
          <path d="M26 85h18M26 93h18M26 101h18M31 82v6M38 90v6M31 98v6" />
        </g>
        <text x="108" y="101" className={s.body}>
          {zh ? '全部物种' : 'All species'}
          <tspan x="292">{zh ? '最近 ↓' : 'Recent ↓'}</tspan>
        </text>
        {silhouettes.map((shape, i) => (
          <g key={shape} transform={`translate(${12 + (i % 3) * 126} ${127 + Math.floor(i / 3) * 184})`}>
            <rect width="114" height="172" rx="8" />
            <rect width="114" height="114" rx="8" fill="url(#tile)" />
            {i === 0 ? (
              <>
                <image href="/card-art.webp" width="114" height="114" />
                <rect x="4" y="5" width="30" height="23" rx="4" fill="var(--gold)" />
                <text className={s.badge} x="19" y="22">
                  {zh ? '新' : 'NEW'}
                </text>
                <rect x="78" y="5" width="32" height="23" rx="4" />
                <text className={s.body} x="94" y="22">
                  ×1
                </text>
              </>
            ) : (
              <path d={shape} fill="var(--surface)" />
            )}
            <text x="57" y="136" className={s.body}>
              {i === 0 ? (zh ? '家猫' : 'Domestic Cat') : '???'}
            </text>
            <rect
              x="25"
              y="146"
              width="64"
              height="20"
              rx="5"
              fill={i > 5 ? 'var(--info)' : i % 2 ? 'var(--primary-top)' : 'var(--muted)'}
            />
            <text x="57" y="161" className={s.badge}>
              {i > 5 ? rare : i % 2 ? uncommon : common}
            </text>
          </g>
        ))}
        {[12, 138, 264].map((x) => (
          <path key={x} d={`M${x} 710v-24q0-8 8-8h98q8 0 8 8v24Z`} fill="url(#tile)" />
        ))}
        <rect
          x="11"
          y="126"
          width="116"
          height="174"
          rx="8"
          fill="none"
          stroke="var(--primary-top)"
          strokeWidth="6"
        />
      </g>
      <rect x="16" y="728" width="70" height="66" rx="8" fill="var(--function-bottom)" />
      <rect x="304" y="728" width="70" height="66" rx="8" fill="var(--function-bottom)" />
      <g className={s.collect}>
        <rect x="16" y="728" width="70" height="66" rx="8" fill="var(--gold)" />
        <circle cx="82" cy="731" r="8" fill="var(--danger-key)" stroke="var(--ink)" strokeWidth="2" />
      </g>
      <path
        fill="currentColor"
        d="M39 739h10v10H39zM53 739h10v10H53zM39 753h10v10H39zM53 753h10v10H53zM332 739h14v12h-14zM326 754h26v10h-26z"
      />
      <text x="51" y="781" className={s.side}>
        {zh ? '图鉴' : 'DEX'}
      </text>
      <g className={s.collect}>
        <path d="M39 739h10v10H39zM53 739h10v10H53zM39 753h10v10H39zM53 753h10v10H53z" />
        <text x="51" y="781" className={s.side}>
          {zh ? '图鉴' : 'DEX'}
        </text>
      </g>
      <text x="339" y="781" className={s.side}>
        {zh ? '个人资料' : 'PROFILE'}
      </text>
      <rect x="108" y="728" width="174" height="62" rx="10" fill="var(--edge)" />
      <g className={s.discover}>
        <text x="195" y="749" className={s.body}>
          {zh ? '剩余次数' : 'SCANS LEFT'}
        </text>
        <text x="195" y="777" className={s.gold}>
          5/5
        </text>
      </g>
      <g className={s.collect}>
        <text x="195" y="749" className={s.body}>
          {zh ? '物种' : 'SPECIES'}
        </text>
        <text x="195" y="777" className={s.gold}>
          1/200
        </text>
      </g>
      <rect x="16" y="803" width="358" height="56" rx="9" fill="url(#key)" />
      <path
        fill="var(--on-primary)"
        fillRule="evenodd"
        d="M150 826h6v-3h10v3h6v13h-22zM157 829v7h8v-7z"
      />
      <text x="213" y="837" className={s.scan}>
        {zh ? '扫描' : 'SCAN'}
      </text>
      <g className={s.analyze}>
        <text x="195" y="32">
          {zh ? '分析中' : 'ANALYZING'}
        </text>
        <path className={s.beam} stroke="var(--primary-top)" strokeWidth="5" d="M0 0h390" />
        <rect
          x="14"
          y="520"
          width="362"
          height="176"
          rx="9"
          fill="var(--speech)"
          stroke="var(--edge)"
          strokeWidth="5"
        />
        <circle cx="317" cy="517" r="42" fill="var(--speech)" stroke="var(--edge)" strokeWidth="3" />
        <image href="/lin.webp" width="78" height="78" x="278" y="478" clipPath="url(#portrait)" />
        <text x="75" y="552" className={s.speaker}>
          {zh ? '林博士' : 'DR. LIN'}
        </text>
        <text x="30" y="586" className={s.speech}>
          {zh ? '这是家猫，Felis catus！' : 'It’s a domestic cat, Felis catus!'}
          <tspan x="30" dy="25">
            {zh ? '你能在它额头的条纹里' : 'Can you spot the M in the stripes'}
          </tspan>
          <tspan x="30" dy="25">
            {zh ? '找到字母 M 吗？' : 'on its forehead?'}
          </tspan>
        </text>
        <rect y="710" width="390" height="174" fill="var(--surface)" />
        <rect x="108" y="728" width="174" height="62" rx="10" fill="var(--edge)" />
        <text x="195" y="765">
          78%
        </text>
        <rect x="117" y="775" width="122" height="6" fill="var(--gold)" />
        <rect x="16" y="803" width="358" height="56" rx="9" fill="var(--raised)" />
        <text x="195" y="837">
          {zh ? '分析中…' : 'ANALYZING…'}
        </text>
      </g>
    </svg>
  )
}

function Card({ zh }: { zh: boolean }) {
  return (
    <svg className={s.card} viewBox="0 0 580 773">
      <rect x="10" y="10" width="560" height="753" stroke="var(--muted)" strokeWidth="20" />
      <path d="M15 50V15H50V30H30V50Z" id="corner" fill="currentColor" />
      <use href="#corner" transform="translate(580 0) scale(-1 1)" />
      <use href="#corner" transform="translate(0 773) scale(1 -1)" />
      <use href="#corner" transform="translate(580 773) scale(-1 -1)" />
      <path d="M286 20h8v10h8v8h10v8h-10v8h-8v10h-8V54h-8v-8h-10v-8h10v-8h8Z" fill="currentColor" />
      <image href="/brand.svg" x="66" y="69" width="180" height="38" />
      <text x="195" y="132">
        {zh ? '家猫' : 'Domestic Cat'}
      </text>
      <text className={s.latin} x="123" y="163">
        Felis catus
      </text>
      <rect x="403" y="75" width="105" height="28" fill="var(--muted)" />
      <text className={s.rarity} x="455" y="96">
        {zh ? '普通' : 'COMMON'}
      </text>
      <text className={s.body} x="500" y="123">
        OVR
      </text>
      <text className={s.gold} x="500" y="157">
        64
      </text>
      <rect x="125" y="173" width="330" height="330" fill="var(--muted)" />
      <image href="/card-art.webp" x="130" y="178" width="320" height="320" />
      <text className={s.trait} x="290" y="534">
        {zh ? '✦ 橘色条纹，白色胸毛' : '✦ Orange stripes, white bib'}
      </text>
      <rect
        x="53"
        y="558"
        width="322"
        height="75"
        rx="8"
        stroke="var(--panel-highlight)"
        strokeWidth="3"
      />
      <path d="M72 580h6v-6h14v6h6v14h-6v6H78v-6h-6zm7 24h12v6H79z" fill="var(--gold)" />
      <text className={s.body} x="232" y="588">
        {zh ? '胡须帮助猫感知' : 'Whiskers help cats sense'}
        <tspan x="214" dy="25">
          {zh ? '周围的障碍物。' : 'nearby obstacles.'}
        </tspan>
      </text>
      <path
        d="M460 569l35 21v40l-35 21-35-21v-40ZM460 589l17 11v20l-17 11-17-11v-20Z"
        stroke="var(--check-border)"
        fill="none"
        strokeWidth="2"
      />
      <path d="M460 549l53 31v60l-53 31-53-31v-60Z" fill="none" stroke="var(--muted)" strokeWidth="2" />
      <path
        d="M460 571l33 20-10 33-23 36-31-32-4-39Z"
        fill="var(--function-bottom)"
        stroke="var(--info)"
        strokeWidth="3"
      />
      <path d="M460 549V671M407 580L513 640M407 640L513 580" stroke="var(--muted)" strokeWidth="2" />
      <path d="M50 682H530" stroke="var(--field-border)" strokeWidth="2" />
      <text x="290" y="729" className={s.body}>
        {zh ? '官方样例' : 'OFFICIAL EXAMPLE'}
      </text>
    </svg>
  )
}

export function Demo({ zh }: { zh: boolean }) {
  return (
    <div className={s.demo}>
      <div
        role="img"
        aria-label={
          zh
            ? '白胸橘猫从实拍变成像素卡，收藏后点亮图鉴中的家猫格。'
            : 'An orange tabby with a white bib turns into a pixel card. Saving it lights up the Domestic Cat tile.'
        }
      >
        <div className={s.photo}>
          <img alt="" src="/tabby.webp" />
        </div>
        <div className={s.phone}>
          <Screen zh={zh} />
        </div>
        <Card zh={zh} />
      </div>
      <div className={s.steps}>
        <span className={s.discover}>{zh ? '发现' : 'Discover.'}</span>
        <span className={s.analyze}>{zh ? '扫描' : 'Scan.'}</span>
        <span className={s.collect}>{zh ? '收藏' : 'Collect.'}</span>
      </div>
    </div>
  )
}
