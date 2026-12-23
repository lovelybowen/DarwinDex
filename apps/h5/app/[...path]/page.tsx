import { notFound } from 'next/navigation'
import { playerRoute } from '../_lib/player-path'
import PlayerEntry from '../page'

export default async function PlayerRoute({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  if (!playerRoute('/' + path.join('/'))) notFound()
  return <PlayerEntry />
}
