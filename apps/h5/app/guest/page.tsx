import Capture from './capture'
import { localGuestEnabled } from './local'

export default function GuestFixture() {
  return localGuestEnabled() ? <Capture /> : null
}
