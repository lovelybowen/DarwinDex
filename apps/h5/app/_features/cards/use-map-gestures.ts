import { useLayoutEffect, useRef, type PointerEvent } from 'react'

type Position = { x: number; y: number }
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n))

function measure(points: Map<number, Position>) {
  const [a, b] = points.values()
  if (!a || !b) return { x: a?.x ?? 0, y: a?.y ?? 0, distance: 0 }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
}

// Move just the chart, keeping the marker and its touch target at a constant size.
export function useMapGestures(expanded: boolean, longitude?: number, latitude?: number) {
  const chart = useRef<HTMLDivElement>(null)
  const touches = useRef(new Map<number, Position>())
  const moved = useRef(false)
  const view = useRef({ x: 0, y: 0, scale: 1 })

  function draw(frame: HTMLElement, x: number, y: number, scale: number) {
    const width = frame.clientWidth * scale
    x = clamp(x, width - frame.clientWidth)
    y = clamp(y, width / 2 - frame.clientHeight)
    view.current = { x, y, scale }
    chart.current!.style.width = scale * 100 + '%'
    chart.current!.style.transform = 'translate(' + -x + 'px,' + -y + 'px)'
  }

  useLayoutEffect(() => {
    const frame = chart.current!.parentElement!
    const points = touches.current
    function reset() {
      const scale = expanded ? 3 : 1
      const width = frame.clientWidth * scale
      let x = (longitude ?? 0) + 180
      let y = 90 - (latitude ?? 0)
      if (expanded && longitude === undefined) {
        // Range paths use longitude and inverted latitude in the SVG viewBox.
        // Prefer a single large region over an empty midpoint between continents.
        let largest = 0
        for (const path of chart.current!.querySelectorAll('path')) {
          const box = path.getBBox()
          if (box.width * box.height <= largest) continue
          largest = box.width * box.height
          x = 180 + box.x + box.width / 2
          y = 90 + box.y + box.height / 2
        }
      }
      draw(
        frame,
        (width * x) / 360 - frame.clientWidth / 2,
        (width * y) / 360 - frame.clientHeight / 2,
        scale,
      )
    }
    reset()
    if (expanded) frame.scrollIntoView({ block: 'nearest' })
    const observer = new ResizeObserver(reset)
    observer.observe(frame)
    return () => {
      observer.disconnect()
      points.clear()
    }
  }, [expanded, longitude, latitude])

  function down(e: PointerEvent<HTMLDivElement>) {
    const points = touches.current
    if (!points.size) moved.current = false
    if (!expanded || e.button !== 0) return
    const target = e.target as HTMLElement
    target.setPointerCapture(e.pointerId)
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size > 1) moved.current = true
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const points = touches.current
    if (!points.has(e.pointerId)) return
    const before = measure(points)
    if (!moved.current && Math.hypot(e.clientX - before.x, e.clientY - before.y) < 6) return
    moved.current = true
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const after = measure(points)
    const viewBox = e.currentTarget.getBoundingClientRect()
    const old = view.current
    const scale = before.distance
      ? Math.max(2, Math.min(8, (old.scale * after.distance) / before.distance))
      : old.scale
    // Keep the geography under the pinch midpoint stationary while zooming.
    const ratio = scale / old.scale
    draw(
      e.currentTarget,
      (old.x + before.x - viewBox.left) * ratio - after.x + viewBox.left,
      (old.y + before.y - viewBox.top) * ratio - after.y + viewBox.top,
      scale,
    )
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    touches.current.delete(e.pointerId)
  }
  return {
    chart,
    moved,
    handlers: {
      onFocus(e: React.FocusEvent<HTMLDivElement>) {
        if (!expanded || !chart.current?.contains(e.target) || !e.target.matches(':focus-visible'))
          return
        const frame = e.currentTarget.getBoundingClientRect()
        const pin = e.target.getBoundingClientRect()
        const { x, y, scale } = view.current
        const dx = pin.left - frame.left
        const dy = pin.top - frame.top
        draw(
          e.currentTarget,
          x + dx - clamp(dx, frame.width - pin.width),
          y + dy - clamp(dy, frame.height - pin.height),
          scale,
        )
        e.target.scrollIntoView({ block: 'nearest' })
      },
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    },
  }
}
