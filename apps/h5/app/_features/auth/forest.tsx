import { useEffect, useRef, useState, type RefObject } from 'react'
import { WoodlandMotion } from './woodland-motion'
import s from './forest.module.css'

export function Forest({ english, delivery }: { english: boolean; delivery: RefObject<number> }) {
  const painting = useRef<HTMLImageElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // The initial HTML may have finished loading the image before hydration.
    if (painting.current?.complete && painting.current.naturalWidth) setReady(true)
  }, [])

  return (
    <div className={s.scene}>
      <div className={s.vista}>
        <img
          ref={painting}
          onLoad={() => setReady(true)}
          className={s.painting}
          src="/forest-encounter.webp"
          width="1024"
          height="1536"
          alt={english ? 'Woodland animals at sunrise' : '清晨森林中的动物'}
          fetchPriority="high"
        />
        <img className={s.brand} src="/brand.svg" width="246" height="52" alt="DarwinDex" />
        {ready && <WoodlandMotion painting={painting} delivery={delivery} />}
      </div>
    </div>
  )
}
