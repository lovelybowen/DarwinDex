import { useEffect } from 'react'

export function useSectionScroll() {
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('main > *'))
    const header = document.querySelector('header')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let last = -Infinity
    let direction = 0
    let distance = 0
    let turned = false

    function position() {
      const bar = header.getBoundingClientRect().bottom
      const index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= bar + 1)
      const current = sections[index]
      if (!current) return
      const rect = current.getBoundingClientRect()
      return { index, above: index === 0 ? scrollY : bar - rect.top, below: rect.bottom - innerHeight }
    }

    // Capture geometry at gesture start, before native touch scrolling moves the page.
    function destination(from: ReturnType<typeof position>, delta: number) {
      if (!from) return
      if (delta < 0 && from.above > 1) return -delta >= from.above ? sections[from.index] : undefined
      if (delta > 0 && from.below > 1) return
      return sections[from.index + Math.sign(delta)]
    }

    function go(target: HTMLElement) {
      target.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' })
    }

    function wheel(event: WheelEvent) {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.shiftKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        document.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('header [id]'))
      )
        return

      const sign = Math.sign(event.deltaY)
      // Treat a trackpad's momentum events as part of the same turn.
      if (event.timeStamp - last > 180 || sign !== direction) {
        distance = 0
        turned = false
      }
      last = event.timeStamp
      direction = sign
      if (turned) {
        event.preventDefault()
        return
      }

      const delta = event.deltaY * [1, 16, innerHeight][event.deltaMode]!
      const target = destination(position(), delta)
      if (!target) return
      event.preventDefault()
      distance += event.deltaMode === 0 ? Math.abs(event.deltaY) : 24
      if (distance < 24) return
      turned = true
      go(target)
    }

    let swipe: { x: number; y: number; from: ReturnType<typeof position> } | undefined
    function start(event: TouchEvent) {
      swipe = undefined
      if (
        event.touches.length !== 1 ||
        document.querySelector('dialog[open]') ||
        window.visualViewport?.scale !== 1
      )
        return
      const touch = event.touches[0]!
      swipe = { x: touch.clientX, y: touch.clientY, from: position() }
    }
    function end(event: TouchEvent) {
      if (!swipe) return
      const touch = event.changedTouches[0]!
      const dy = swipe.y - touch.clientY
      const target = destination(swipe.from, dy)
      if (target && Math.abs(dy) > Math.max(60, Math.abs(swipe.x - touch.clientX))) {
        requestAnimationFrame(() => go(target))
      }
      swipe = undefined
    }

    const main = document.querySelector('main')!
    main.addEventListener('touchstart', start, { passive: true })
    main.addEventListener('touchend', end, { passive: true })
    window.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('wheel', wheel)
      main.removeEventListener('touchstart', start)
      main.removeEventListener('touchend', end)
    }
  }, [])
}
