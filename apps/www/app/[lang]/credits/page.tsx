import { readFileSync } from 'node:fs'
import { Reader } from '../../_features/documents'

export default function Page() {
  const licenses = ['Press Start 2P', 'VT323', 'FieldPixel'].map((name) => ({
    name,
    text: readFileSync('public/licenses/' + name.replaceAll(' ', '') + '-OFL.txt', 'utf8'),
  }))
  return <Reader page="credits" licenses={licenses} />
}
