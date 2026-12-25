import { Artwork } from './artwork'
import bank from '../_art/forest-bank.avif'
import valley from '../_art/valley.avif'
import river from '../_art/kingfisher-walk.avif'
import moonlit from '../_art/moonlit.avif'
import portrait from '../_art/moonlit-portrait.avif'

const scenes = { 'forest-bank': bank, valley, 'kingfisher-walk': river, moonlit }

export function Scenery({ name }: { name: keyof typeof scenes }) {
  const image = scenes[name]
  return (
    <Artwork
      backdrop={name}
      alt=""
      decoding="async"
      fetchPriority="low"
      avif={image.src}
      src={`/${name}.webp`}
      portrait={name === 'moonlit' ? { avif: portrait.src, src: '/moonlit-portrait.webp' } : undefined}
    />
  )
}
