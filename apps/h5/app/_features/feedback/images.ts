export type Attachment = { src: string }

export async function compress(file: File): Promise<Attachment> {
  if (
    ![
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'image/avif',
      'image/gif',
    ].includes(file.type)
  )
    throw new Error()
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const src = canvas.toDataURL('image/jpeg', 0.82)
    if (!src.startsWith('data:image/jpeg;base64,') || src.length > 3000000) throw new Error()
    return { src }
  } finally {
    URL.revokeObjectURL(url)
  }
}
