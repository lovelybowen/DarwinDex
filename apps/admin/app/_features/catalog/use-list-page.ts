import { useState } from 'react'

export function useListPage<T>(items: T[], values: (row: T) => string[], size = 8) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const matches = term
    ? items.filter((row) => values(row).some((value) => value.toLowerCase().includes(term)))
    : items
  const { rows, pager, resetPage } = usePagination(matches, size)
  return {
    rows,
    pager,
    query,
    search: (text: string) => {
      setQuery(text)
      resetPage()
    },
  }
}

export function usePagination<T>(items: T[], size = 10, initialOffset = 0) {
  const [offset, move] = useState(initialOffset)
  const start = offset < items.length ? offset : 0
  const rows = items.slice(start, start + size)
  return {
    rows,
    resetPage: () => move(0),
    pager: {
      first: start,
      total: items.length,
      count: rows.length,
      previous: start ? () => move(start - size) : undefined,
      next: start + size < items.length ? () => move(start + size) : undefined,
    },
  }
}
