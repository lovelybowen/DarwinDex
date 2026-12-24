// The owner's lifetime outlasts the request timeout. Revoke on unmount or loss of access.
export async function decodePrivateImage(blob: Blob, lifetime: AbortSignal) {
  lifetime.throwIfAborted()
  const url = URL.createObjectURL(blob)
  const release = () => URL.revokeObjectURL(url)
  lifetime.addEventListener('abort', release, { once: true })
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    lifetime.throwIfAborted()
    return url
  } catch (error) {
    lifetime.removeEventListener('abort', release)
    if (!lifetime.aborted) release()
    throw error
  }
}
