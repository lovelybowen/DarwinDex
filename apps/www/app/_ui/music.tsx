import { useEffect, useRef, useState } from 'react'

const preference = 'darwindex_music'
const track = '/lets-explore-together.mp3'

export function Music({ zh, onToggle }: { zh: boolean; onToggle: () => void }) {
  const toggleMusic = useRef<() => void>(undefined)
  const player = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const audio = player.current!
    let enabled = false
    let frame = 0

    function fade(target: number) {
      cancelAnimationFrame(frame)
      const start = performance.now()
      const initial = audio.volume
      function step(now: number) {
        const progress = Math.min(1, Math.max(0, now - start) / 350)
        audio.volume = initial + (target - initial) * progress
        if (progress < 1) frame = requestAnimationFrame(step)
        else if (!target) audio.pause()
      }
      frame = requestAnimationFrame(step)
    }

    function sync() {
      cancelAnimationFrame(frame)
      if (document.hidden) {
        audio.pause()
      } else if (!enabled) {
        if (!audio.paused) fade(0)
      } else {
        if (!audio.src || audio.error) audio.src = track
        if (!audio.paused) return fade(0.55)
        audio.volume = 0
        audio.play().catch((error) => {
          if (!enabled || document.hidden || error.name === 'AbortError') return
          enabled = false
          setPlaying(false)
          setFailed(error.name !== 'NotAllowedError')
        })
      }
    }

    function started() {
      if (!enabled || document.hidden) return audio.pause()
      setPlaying(true)
      fade(0.55)
    }

    function toggle() {
      enabled = !enabled
      setFailed(false)
      setPlaying(enabled)
      try {
        localStorage.setItem(preference, enabled ? 'on' : 'off')
      } catch {
        // Playback also works when storage is blocked.
      }
      sync()
    }

    toggleMusic.current = toggle
    audio.addEventListener('playing', started)
    document.addEventListener('visibilitychange', sync)
    try {
      enabled = localStorage.getItem(preference) === 'on'
    } catch {
      // First visits and private sessions start silent.
    }
    if (enabled) sync()
    return () => {
      enabled = false
      cancelAnimationFrame(frame)
      audio.pause()
      toggleMusic.current = undefined
      audio.removeEventListener('playing', started)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  const label = zh ? '背景音乐《一起出发吧》' : 'Background music: Let’s Explore Together'
  const retry = zh ? '播放失败，点击重试' : 'Playback failed, try again'
  return (
    <>
      <button
        type="button"
        aria-pressed={playing}
        aria-label={failed ? retry : label}
        title={failed ? retry : label}
        onClick={() => {
          onToggle()
          toggleMusic.current?.()
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M1 9h4V7h2V5h2V3h3v18H9v-2H7v-2H5v-2H1z" />
          <path
            d={
              playing
                ? 'M14 8h2v2h2v4h-2v2h-2zM18 4h2v2h2v3h2v6h-2v3h-2v2h-2v-3h2V7h-2z'
                : 'M14 8h3v2h3V8h3v3h-3v2h3v3h-3v-2h-3v2h-3v-3h3v-2h-3z'
            }
          />
        </svg>
      </button>
      <audio ref={player} loop preload="none" />
    </>
  )
}
