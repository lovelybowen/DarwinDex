// Diagnostic notes are local to the reviewer. Never feed them into identification or drawing.
const fields = [
  'subject',
  'evidence',
  'distinction',
  'uncertainty',
  'pose',
  'view',
  'occlusions',
  'environment',
  'alternative',
]

export function observationNotes(result, translations = {}) {
  const notes = { zh: {}, en: {} }
  for (const key of fields) {
    const original = result[key]?.trim()
    if (!original) continue
    for (const lang of ['zh', 'en']) {
      const matches = (text) =>
        typeof text === 'string' &&
        (lang === 'zh'
          ? /\p{Script=Han}/u.test(text) && !/[a-z]{2}/i.test(text)
          : /[a-z]/i.test(text) && !/\p{Script=Han}/u.test(text))
      if (matches(original)) notes[lang][key] = { text: original }
      else if (
        Object.hasOwn(translations[lang] ?? {}, original) &&
        matches(translations[lang][original])
      ) {
        notes[lang][key] = { text: translations[lang][original], translated: true }
      } else if (Object.hasOwn(translations, original) && matches(translations[original])) {
        notes[lang][key] = { text: translations[original], translated: true }
      } else if (key === 'alternative' && /^[A-Z][a-z]+ [a-z]+$/.test(original)) {
        notes[lang][key] = { text: original }
      } else notes[lang][key] = { unavailable: true }
    }
  }
  return notes
}
