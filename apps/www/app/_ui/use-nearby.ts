import { useEffect, useRef, useState } from 'react'

// Keep the section's layout and anchor in the document while deferring its artwork.
export function useNearby<T extends HTMLElement>(margin = 400) {
  const ref = useRef<T>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    const distance = connection?.saveData ? -1 : margin
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setReady(true)
        observer.disconnect()
      },
      { rootMargin: distance + 'px 0px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [margin])
  return { ref, ready }
}
