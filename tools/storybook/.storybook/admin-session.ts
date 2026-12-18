// A101 starts signed out. Submitting the form always exercises its retryable error.
export function useAdminSession() {
  return { view: 'login' as const }
}

export const api = {
  async POST() {
    return { error: { code: 'unavailable' } }
  },
}
