export function editCode(digits: readonly string[], index: number, text: string) {
  const value = text.normalize('NFKC').replace(/[\s-]/g, '')
  if (!/^\d{0,6}$/.test(value) || (text && !value)) return
  // A full clipboard or autofill code replaces every slot even when editing midway.
  const start = value.length === 6 ? 0 : index
  if (start + value.length > 6) return
  const next = [...digits]
  next.splice(start, value.length || 1, ...(value ? [...value] : ['']))
  const after = start + value.length
  return { next, cursor: after < 6 && !next[after] ? after : next.indexOf('') }
}
