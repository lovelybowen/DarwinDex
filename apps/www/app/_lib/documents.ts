export const pages = [
  { path: 'privacy', title: ['Privacy Policy', '隐私政策'], short: ['Privacy', '隐私'] },
  { path: 'terms', title: ['Terms of Use', '用户协议'], short: ['Terms', '协议'] },
  { path: 'credits', title: ['Credits & Attribution', '来源与署名'], short: ['Credits', '署名'] },
] as const

export type Page = (typeof pages)[number]['path']
