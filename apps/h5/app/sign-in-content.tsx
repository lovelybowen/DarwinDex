type Translate = (zh: string, en: string) => string

export function Policy({ privacy, tr }: { privacy: boolean; tr: Translate }) {
  return (
    <article>
      <h1>{privacy ? tr('隐私政策', 'Privacy Policy') : tr('用户协议', 'Terms of Use')}</h1>
      <small>
        {tr('评审稿 · 首发地区和服务商待核定', 'Draft · Regions and providers pending review')}
      </small>
      {privacy ? (
        <>
          <p>
            {tr(
              '邮箱用于登录与找回同一账号。邮箱验证仅证明邮箱归属。',
              'Email verifies ownership and lets you return to your account. It does not prove age.',
            )}
          </p>
          <p>
            {tr(
              '取景预览不上传。扫描提交一张照片，用于 AI 识别与绘图。授权管理员可查阅原照，访问会留痕。保存发现地点和使用地区辅助识别分别征得许可。',
              'The preview stays on your device. Scanning sends one photo for AI identification and illustration. Authorized administrators may view originals and access is logged. Saving locations and regional identification require separate permission.',
            )}
          </p>
          <p>
            {tr(
              '待收藏期间保留原照。丢弃后不可再查看，入鉴后保留至删卡或删号。分享图不含原照或位置，已转发的图片无法撤回。',
              'Pending cards keep the original. Discarding removes access. Collected originals stay until card or account deletion. Shared images exclude originals and locations. Forwarded copies cannot be recalled.',
            )}
          </p>
        </>
      ) : (
        <>
          <p>
            {tr(
              '仅向符合所在地区准入条件的成年人开放。请使用自己的邮箱验证登录。请勿惊扰动物或拍摄他人隐私。',
              'Only eligible adults may play. Verify your own email. Respect wildlife and the privacy of others.',
            )}
          </p>
          <p>
            {tr(
              '每天初始有 5 次免费扫描。系统故障确认后返还次数。可手动入鉴，成卡满 30 分钟自动入鉴。丢弃不退次。',
              'Start with five free scans a day. Confirmed system failures refund a scan. Save manually or let the card save automatically after 30 minutes. Discarding does not refund a scan.',
            )}
          </p>
          <p>
            {tr(
              '识别可能出错，请通过反馈告知我们。稀有度仅代表游戏档位。请只分享有权使用的图片。',
              'Identification can be wrong. Report errors through feedback. Rarity is a game rating. Share only images you have permission to use.',
            )}
          </p>
        </>
      )}
      <button onClick={() => history.back()}>{tr('返回登录', 'Back to sign-in')}</button>
    </article>
  )
}

export function Fox({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 20 18" width="80" shapeRendering="crispEdges">
      <path fill="var(--edge)" d="M1 0h3v2h2v2h8V2h2V0h3v9h1v4h-3v2h-4v2H7v-2H3v-2H0V9h1z" />
      <path fill="var(--brand-orange)" d="M2 2h2v2h2v1h8V4h2V2h2v8h1v2h-4v2H5v-2H1v-2h1z" />
      <path fill="var(--speech)" d="M1 10h4v2h3v-1h4v1h3v-2h4v2h-3v2h-4v2H8v-2H4v-2H1z" />
      <path fill="var(--edge)" d="M5 8h2v3H5zM13 8h2v3h-2zM9 12h2v2H9z" />
    </svg>
  )
}

const letters = [
  [
    'mint',
    'M31 5h8v2h2v2h2v9h-2v2h-2v1h-8zM35 8v10h3v-2h1v-6h-1V8zM45 9h8v2h2v10H45v-7h6v-2h-6zM49 16v2h2v-2z',
  ],
  ['teal', 'M57 9h4v2h2V9h4v4h-4v2h-2v6h-4z'],
  ['sky', 'M68 9h3v8h2v-5h3v5h2V9h3v10h-2v2h-4v-2h-1v2h-4v-2h-2zM83 5h3v3h-3zM83 9h3v12h-3z'],
  ['violet', 'M88 9h8v2h2v10h-4v-9h-3v9h-3z'],
  [
    'gold',
    'M100 5h7v2h2v2h1v9h-1v2h-2v1h-7zM103 8v10h3v-2h1v-6h-1V8zM112 9h8v7h-5v2h5v3h-8zM115 12v2h2v-2z',
  ],
  ['orange', 'M122 9h3v3h3V9h3v4h-2v3h2v5h-3v-4h-3v4h-3v-5h2v-3h-2z'],
]
export function Brand() {
  return (
    <svg role="img" aria-label="DarwinDex" viewBox="0 0 123 26" width="207" shapeRendering="crispEdges">
      <g stroke="var(--brand-outline)" strokeWidth="2" paintOrder="stroke" fill="var(--brand-gold)">
        <path d="M1 7h5v6H1zM7 2h5v7H7zM14 2h5v7h-5zM20 7h5v6h-5zM9 11h8v2h3v3h3v6h-3v2h-5v-1h-4v1H6v-2H3v-6h3v-3h3z" />
        <g transform="translate(2 0) scale(.915 1)" fillRule="evenodd">
          {letters.map(([name, d]) => (
            <path key={name} fill={`var(--brand-${name})`} d={d} />
          ))}
        </g>
      </g>
      <path fill="var(--speech)" d="M8 2h3v1H8zM15 2h3v1h-3zM2 7h3v1H2zM21 7h3v1h-3z" />
      <path fill="var(--brand-orange)" d="M3 20h3v2h5v2H6v-2H3zM23 20h-3v2h-5v2h5v-2h3z" />
      <path fill="var(--brand-outline)" d="M12 13h2v3h3v2h-3v3h-2v-3H9v-2h3z" />
    </svg>
  )
}
