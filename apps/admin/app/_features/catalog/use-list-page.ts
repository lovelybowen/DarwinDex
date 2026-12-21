import { useState } from 'react'

export function useListPage<T>(items: T[], values: (row: T) => string[], size = 8) {
  const [query, setQuery] = useState('')
  const [offset, move] = useState(0)
  const term = query.trim().toLowerCase()
  const matches = term
    ? items.filter((row) => values(row).some((value) => value.toLowerCase().includes(term)))
    : items
  const start = offset < matches.length ? offset : 0
  const rows = matches.slice(start, start + size)
  return {
    rows,
    query,
    search: (text: string) => {
      setQuery(text)
      move(0)
    },
    pager: {
      first: start,
      total: matches.length,
      count: rows.length,
      previous: start ? () => move(start - size) : undefined,
      next: start + size < matches.length ? () => move(start + size) : undefined,
    },
  }
}
