export function stamp(time: string, year = false, locale = 'en-US') {
  const date = new Date(time)
  const day = date.toLocaleDateString(locale, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
  })
  return day + ' · ' + date.toISOString().slice(11, 16)
}

export function utcStamp(at: string, seconds = false) {
  return new Date(at)
    .toISOString()
    .slice(0, seconds ? 19 : 16)
    .replace('T', ' ')
}
