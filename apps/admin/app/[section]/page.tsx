import { sections } from '../_lib/sections'
import Admin from '../page'

export const dynamicParams = false

export function generateStaticParams() {
  return sections.flatMap(({ slug }) => (slug ? [{ section: slug }] : []))
}

export default function SectionPage() {
  return <Admin />
}
