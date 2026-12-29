import { scrollToContentStart } from '../_lib/scroll'
import {
  LayoutDashboard,
  Users,
  ScanLine,
  PawPrint,
  MessagesSquare,
  Wallet,
  Settings,
  ScrollText,
} from 'lucide-react'

export const sections = [
  {
    key: 'dashboard',
    en: 'Dashboard',
    zh: '运营概览',
    icon: LayoutDashboard,
    slug: '',
  },
  {
    key: 'players',
    en: 'Users',
    zh: '用户',
    icon: Users,
    slug: 'users',
  },
  {
    key: 'scans',
    en: 'Scans',
    zh: '扫描',
    icon: ScanLine,
    slug: 'scans',
  },
  {
    key: 'catalog',
    en: 'Species',
    zh: '物种',
    icon: PawPrint,
    slug: 'species',
  },
  {
    key: 'feedback',
    en: 'Feedback',
    zh: '反馈',
    icon: MessagesSquare,
    slug: 'feedback',
  },
  {
    key: 'budgets',
    en: 'Usage & Budget',
    zh: '用量与预算',
    icon: Wallet,
    slug: 'budgets',
  },
  {
    key: 'settings',
    en: 'Settings',
    zh: '设置',
    icon: Settings,
    slug: 'settings',
  },
  {
    key: 'activity',
    en: 'Activity Logs',
    zh: '操作日志',
    icon: ScrollText,
    slug: 'activity',
  },
] as const

export type Section = (typeof sections)[number]['key']

export const speciesMenus = [
  { slug: 'catalog', en: 'Species catalog', zh: '物种库' },
  { slug: 'categories', en: 'Categories', zh: '物种分类' },
] as const
export type SpeciesMenu = (typeof speciesMenus)[number]['slug']

export function navigateSpecies(slug: SpeciesMenu) {
  const path = '/species/' + slug
  if (window.location.pathname !== path) window.history.pushState(null, '', path)
  scrollToContentStart()
}
