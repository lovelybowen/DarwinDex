import { useLayoutEffect, useRef } from 'react'
import { ClueGuide } from '../cards'
import { cluePosition } from './clue-position'
import type { Entry } from './use-dex'
import s from './dex.module.css'

// Reviewed category hints for catalog entries that predate discovery clues.
const hints: Record<Entry['silhouette'], [string, string]> = {
  fish: [
    '看看池塘水面下，芦苇丛边也许有鳞片闪光。',
    'Look just below the surface of a pond. Watch for a flash of scales near the reeds.',
  ],
  bird: [
    '清晨听听树梢的声音，看看枝头有没有轻轻晃动。',
    'Listen at dawn. Watch for a branch trembling high in a tree.',
  ],
  quadruped: [
    '留意安静角落里轻轻移动的耳朵和脚印。',
    'Look for twitching ears and little tracks in a quiet corner.',
  ],
  turtle: [
    '远远观察晒暖的石头，留意缓慢移动的身影。',
    'Watch a sunlit rock from a distance. Look for slow movement.',
  ],
  butterfly: [
    '看看花瓣间，留意随风轻轻摆动的翅膀。',
    'Look among the petals for wings moving in the breeze.',
  ],
  spider: [
    '看看树枝间是否有一根反光的细丝。',
    'Watch for a fine thread catching the light between twigs.',
  ],
  frog: [
    '雨后听听水边的声音，留意叶子下的动静。',
    'Listen near water after rain. Look for movement beneath the leaves.',
  ],
  animal: [
    '在安静的地方停一停，留意周围细小的动静。',
    'Pause in a quiet place and watch for tiny movements.',
  ],
}

export function Clue({ entry, english, close }: { entry: Entry; english: boolean; close: () => void }) {
  const [zh, en] = hints[entry.silhouette]
  const bubble = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = bubble.current!
    const tile = document.getElementById('entry-' + entry.key)
    if (!tile) return close()
    const trigger = tile.querySelector('button')!
    const viewport = panel.closest('section')!.parentElement!
    const initialScroll = viewport.scrollTop
    function onScroll() {
      if (viewport.scrollTop !== initialScroll) close()
    }
    function position() {
      const { above, maxHeight, left, top, tip } = cluePosition(
        trigger.getBoundingClientRect(),
        { width: panel.offsetWidth, height: panel.offsetHeight },
        viewport.getBoundingClientRect(),
        { width: innerWidth, height: innerHeight },
      )
      panel.dataset.above = String(above)
      panel.style.maxHeight = maxHeight + 'px'
      panel.style.left = left + 'px'
      panel.style.top = top + 'px'
      panel.style.setProperty('--tip', tip + 'px')
    }
    function dismiss(event: Event) {
      if (!panel.contains(event.target as Node) && !trigger.contains(event.target as Node)) close()
    }
    position()
    panel.focus({ preventScroll: true })
    const observer = new ResizeObserver(position)
    observer.observe(viewport)
    observer.observe(trigger)
    observer.observe(panel)
    window.addEventListener('resize', position)
    viewport.addEventListener('scroll', onScroll)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      viewport.removeEventListener('scroll', onScroll)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [entry])
  function finish() {
    document
      .getElementById('entry-' + entry.key)
      ?.querySelector('button')
      ?.focus({ preventScroll: true })
    close()
  }
  return (
    <div
      ref={bubble}
      className={s.clue}
      role="dialog"
      aria-label={english ? 'Discovery clue' : '发现线索'}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') finish()
      }}
    >
      <ClueGuide key={entry.key} english={english} guide={entry.clue ?? { zh, en }} close={finish} />
    </div>
  )
}
