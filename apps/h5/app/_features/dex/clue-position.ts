type Bounds = { top: number; bottom: number }

export function cluePosition(
  tile: Bounds & { left: number; width: number },
  panel: { width: number; height: number },
  list: Bounds,
  screen: { width: number; height: number },
) {
  const margin = 12
  const gap = 18
  const center = tile.left + tile.width / 2
  const left = Math.max(margin, Math.min(center - panel.width / 2, screen.width - panel.width - margin))
  const below = screen.height - tile.bottom
  const needed = panel.height + gap * 2
  const above = list.bottom - tile.bottom < needed && (tile.top - list.top >= needed || tile.top > below)
  const maxHeight = Math.max(0, (above ? tile.top : below) - gap - margin)
  const top = above ? tile.top - Math.min(panel.height, maxHeight) - gap : tile.bottom + gap
  return { above, left, top, maxHeight, tip: center - left }
}
