export function stamp(time: string, year = false) {
  const date = new Date(time)
  const day = date.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
  })
  return day + ' · ' + date.toISOString().slice(11, 16)
}
