import {
  Activity,
  CalendarDays,
  ChartColumn,
  ChartPie,
  CircleDollarSign,
  Clock,
  History,
  Layers,
  Library,
  PawPrint,
  ScanLine,
  SquareCheck,
  TrendingUp,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'

const icons = {
  new: UserPlus,
  users: Users,
  active: Activity,
  scan: ScanLine,
  book: Library,
  back: History,
  bars: ChartColumn,
  trend: TrendingUp,
  paw: PawPrint,
  card: SquareCheck,
  clock: Clock,
  wallet: Wallet,
  cost: CircleDollarSign,
  alert: TriangleAlert,
  pie: ChartPie,
  calendar: CalendarDays,
  stack: Layers,
}
export function Icon({ name }: { name: keyof typeof icons }) {
  const Glyph = icons[name]
  return <Glyph size={17} aria-hidden />
}
