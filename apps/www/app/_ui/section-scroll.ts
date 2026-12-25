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

    function canScrollList(target: EventTarget | null, delta: number) {
      const list = target instanceof Element ? target.closest('[data-faq-list]') : null
      if (!list) return false
      return delta < 0 ? list.scrollTop > 1 : list.scrollTop + list.clientHeight < list.scrollHeight - 1
    }

    function wheel(event: WheelEvent) {
      if (stopTurn) reset()
      if (
        event.defaultPrevented ||
        canScrollList(event.target, event.deltaY) ||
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
      const from = position()
      // An expanded answer can make a section taller than the viewport. Stop at
      // its bottom before a large wheel delta carries us across later sections.
      if (from && from.below > 1 && delta >= from.below && from.index < sections.length - 1) {
        event.preventDefault()
        turned = true
        window.scrollBy({ top: from.below, behavior: 'instant' })
        return
      }
      const target = destination(from, delta)
      if (!target) return
      event.preventDefault()
      distance += event.deltaMode === 0 ? Math.abs(event.deltaY) : 24
      if (distance < 24) return
      turned = true
      go(target)
    }

    const main = document.querySelector('main')!
    let swipe: { x: number; y: number; origin: number; from: ReturnType<typeof position> } | undefined
    let stopTurn: (() => void) | undefined

    function reset() {
      swipe = undefined
      stopTurn?.()
      stopTurn = undefined
      main.removeAttribute('data-turning')
    }

    function turn(target: HTMLElement) {
      if (reduced.matches) {
        go(target)
        return reset()
      }
      const offset = () =>
        target.getBoundingClientRect().top -
        (target === sections[0] ? 0 : header.getBoundingClientRect().bottom)
      const distance = offset()
      const started = performance.now()
      let frame = requestAnimationFrame(advance)

      // Keep the remaining distance relative to the section as mobile browser bars resize the viewport.
      function advance() {
        cancelAnimationFrame(frame)
        const remaining = Math.max(0, 1 - (performance.now() - started) / 320)
        window.scrollBy({ top: offset() - distance * remaining ** 3, behavior: 'instant' })
        if (remaining > 0) frame = requestAnimationFrame(advance)
        else reset()
      }
      window.addEventListener('resize', advance)
      stopTurn = () => {
        cancelAnimationFrame(frame)
        window.removeEventListener('resize', advance)
      }
    }

    function start(event: TouchEvent) {
      reset()
      if (
        !main.contains(event.target as Node) ||
        event.touches.length !== 1 ||
        document.querySelector('dialog[open]') ||
        window.visualViewport?.scale !== 1
      )
        return
      const touch = event.touches[0]!
      swipe = { x: touch.clientX, y: touch.clientY, origin: scrollY, from: position() }
    }

    function move(event: TouchEvent) {
      if (!swipe) return
      const touch = event.touches[0]!
      const dy = swipe.y - touch.clientY
      if (!main.hasAttribute('data-turning')) {
        // Leave horizontal gestures and scrolling inside tall sections to their existing handlers.
        if (
          !event.cancelable ||
          canScrollList(event.target, dy) ||
          Math.abs(dy) <= Math.abs(swipe.x - touch.clientX) ||
          !destination(swipe.from, dy)
        )
          return reset()
        main.setAttribute('data-turning', '')
      }
      // A native fling or snap would otherwise compete with the turn after release.
      event.preventDefault()
      window.scrollTo({ top: swipe.origin + dy, behavior: 'instant' })
    }

    function end(event: TouchEvent) {
      if (!swipe || !main.hasAttribute('data-turning')) return reset()
      const touch = event.changedTouches[0]!
      const dy = swipe.y - touch.clientY
      const target =
        Math.abs(dy) > Math.max(60, Math.abs(swipe.x - touch.clientX))
          ? destination(swipe.from, dy)
          : undefined
      swipe = undefined
      if (target) turn(target)
      else reset()
    }

    window.addEventListener('touchstart', start, { passive: true })
    main.addEventListener('touchmove', move, { passive: false })
    main.addEventListener('touchend', end, { passive: true })
    main.addEventListener('touchcancel', reset)
    window.addEventListener('wheel', wheel, { passive: false })
    return () => {
      reset()
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('touchstart', start)
      main.removeEventListener('touchmove', move)
      main.removeEventListener('touchend', end)
      main.removeEventListener('touchcancel', reset)
    }
  }, [])
}
