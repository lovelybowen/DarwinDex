import Capture from '../guest-capture'

// Retain the migration fixture only for local and develop smoke tests.
export default function GuestFixture() {
  return process.env.NEXT_PUBLIC_DEVELOP_TESTERS === '1' ||
    process.env.NEXT_PUBLIC_API_URL === 'http://127.0.0.1:56324' ? (
    <Capture />
  ) : null
}
