// Only installed on the disposable stack. No location or account data enters this adapter.
export const controlledIdentification = async ({ photo }: { photo: Uint8Array }) => {
  if (!photo.length) return { clear: false }
  return {
    clear: true,
    subject: 'single',
    evidence: ['triangular ears', 'short muzzle with whiskers'],
    sourceId: 'fixture:cat',
    scientificName: 'Felis catus',
    traits: [
      { zh: '额头M形纹', en: 'M-shaped forehead stripes' },
      { zh: '白胸毛', en: 'White bib' },
    ],
    guide: {
      zh: '看见它额头上像 M 的条纹了吗？',
      en: 'Can you spot the M in the stripes on its forehead?',
    },
  }
}
