// Only the public language preference is shared across these two production hosts.
function sharedDomain() {
  return location.hostname === 'www.darwindex.app' || location.hostname === 'app.darwindex.app'
}

function savedLanguage() {
  return document.cookie.match(/(?:^|;\s*)darwindex_language=(zh|en)(?:;|$)/)?.[1]
}

export type LanguageCode = 'zh' | 'en'

export function saveLanguage(language: LanguageCode) {
  const domain = sharedDomain() ? '; Domain=darwindex.app; Secure' : ''
  document.cookie = `darwindex_language=${language}; Path=/; Max-Age=31536000; SameSite=Lax${domain}`
}

export function prefersChinese() {
  let language = savedLanguage()
  if (language && sharedDomain()) {
    // Remove the former host-only value before reading the domain cookie.
    // Preserve a legacy choice only if the other app hasn't set a shared one.
    document.cookie = 'darwindex_language=; Path=/; Max-Age=0; SameSite=Lax; Secure'
    const shared = savedLanguage()
    if (!shared) saveLanguage(language === 'zh' ? 'zh' : 'en')
    else language = shared
  }
  return language ? language === 'zh' : /^zh/i.test(navigator.language)
}
