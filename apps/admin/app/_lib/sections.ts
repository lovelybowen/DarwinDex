export const sections = [
  {
    key: 'dashboard',
    en: 'Dashboard',
    zh: '运营概览',
    icon: 'M2 2H7V7H2ZM10 2H15V7H10ZM2 10H7V15H2ZM10 10H15V15H10Z',
    slug: '',
  },
  {
    key: 'players',
    en: 'Users',
    zh: '用户',
    icon: 'M4 2H9V7H4ZM2 16V11H11V16M12 3H15V7H12M13 11H17V16',
    slug: 'users',
  },
  {
    key: 'scans',
    en: 'Scans',
    zh: '扫描',
    icon: 'M2 6V3H6V1H12V3H16V15H2ZM6 7H12V12H6Z',
    slug: 'scans',
  },
  {
    key: 'catalog',
    en: 'Species',
    zh: '物种',
    icon: 'M1 3H6L9 5L12 3H17V15H12L9 17L6 15H1ZM9 5V17',
    slug: 'species',
  },
  {
    key: 'feedback',
    en: 'Feedback',
    zh: '反馈',
    icon: 'M2 2H16V13H6L2 17ZM5 6H13M5 9H10',
    slug: 'feedback',
  },
  {
    key: 'budgets',
    en: 'Usage & Budget',
    zh: '用量与预算',
    icon: 'M2 3H16V15H2ZM2 7H16M5 10H9',
    slug: 'budgets',
  },
  {
    key: 'settings',
    en: 'Settings',
    zh: '设置',
    icon: 'M2 5H16M2 13H16M5 2V8M13 10V16',
    slug: 'settings',
  },
  {
    key: 'activity',
    en: 'Activity Logs',
    zh: '操作日志',
    icon: 'M4 2H14V16H4ZM6 5H12M6 8H12M6 11H10',
    slug: 'activity',
  },
] as const

export type Section = (typeof sections)[number]['key']

export const speciesMenus = [
  { slug: 'categories', en: 'Categories', zh: '分类管理' },
  { slug: 'catalog', en: 'Species catalog', zh: '物种图鉴' },
  { slug: 'batches', en: 'Batch drafts', zh: '批量建稿' },
] as const
export type SpeciesMenu = (typeof speciesMenus)[number]['slug']

export function navigateSpecies(slug: SpeciesMenu) {
  const path = '/species/' + slug
  if (window.location.pathname !== path) window.history.pushState(null, '', path)
  window.scrollTo(0, 0)
}
