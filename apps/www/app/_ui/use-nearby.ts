import { useEffect, useRef, useState } from 'react'

// Keep the section's layout and anchor in the document while deferring its artwork.
export function useNearby<T extends HTMLElement>(margin = 400) {
  const ref = useRef<T>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setReady(true)
        observer.disconnect()
      },
      { rootMargin: margin + 'px 0px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [margin])
  return { ref, ready }
}
