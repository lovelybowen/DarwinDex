// Keep the guest migration sample out of builds pointing at cloud services.
export function localGuestEnabled() {
  const auth = process.env.NEXT_PUBLIC_SUPABASE_URL
  return (
    process.env.NEXT_PUBLIC_API_URL === 'http://127.0.0.1:56324' &&
    (auth === 'http://127.0.0.1:56321' || auth === 'http://127.0.0.1:56421')
  )
}
