import { useEffect, useRef, useState } from 'react'

// Match the crop when mapping a tap to the sensor.
const crop = { x: 0.5, y: 0.48 }
export const objectPosition = `${crop.x * 100}% ${crop.y * 100}%`

// Image Capture extends the DOM track types in supporting browsers.
type CameraSettings = {
  focusMode?: string
  pointsOfInterest?: { x: number; y: number }[]
  zoom?: number
  torch?: boolean
}
type Range = { min: number; max: number; step?: number }
type Capabilities = {
  focusMode?: string[]
  pointsOfInterest?: boolean
  zoom?: Range
  torch?: boolean | boolean[]
}
type Controls = { zoom?: number; torch?: boolean; focus?: boolean }
type CameraState = 'opening' | 'live' | 'denied' | 'unsupported' | 'interrupted'

function stop(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

function controlsFor(track: MediaStreamTrack, update: (controls: Controls) => void) {
  const caps = (track.getCapabilities?.() ?? {}) as Capabilities
  const settings: CameraSettings = track.getSettings()
  const supported = navigator.mediaDevices.getSupportedConstraints?.() as
    { pointsOfInterest?: boolean } | undefined
  const range = caps.zoom
  const automatic = caps.focusMode?.includes('continuous')
  const controls: Controls = {
    zoom: range && range.max > range.min ? settings.zoom : undefined,
    torch:
      caps.torch === true || (Array.isArray(caps.torch) && caps.torch.includes(true))
        ? false
        : undefined,
    focus:
      !!(caps.pointsOfInterest || supported?.pointsOfInterest) &&
      !!(automatic || caps.focusMode?.includes('single-shot')),
  }
  update({ ...controls })

  // Each call replaces the previous constraints. Keep the other controls intact
  // and coalesce pinch moves while the driver is still applying the last one.
  let applied: CameraSettings = {}
  let pending: CameraSettings = {}
  let busy = false
  async function apply(change: CameraSettings) {
    Object.assign(pending, change)
    if (busy) return
    busy = true
    while (Object.keys(pending).length && track.readyState === 'live') {
      const next = pending
      pending = {}
      const options = { ...applied, ...next }
      try {
        await track.applyConstraints({ advanced: [options as MediaTrackConstraintSet] })
        const actual: CameraSettings = track.getSettings()
        applied = options
        if (next.zoom !== undefined) controls.zoom = actual.zoom
        if (next.torch !== undefined) {
          controls.torch = actual.torch === next.torch ? actual.torch : undefined
          if (controls.torch === undefined) delete applied.torch
        }
      } catch {
        if (next.zoom !== undefined) controls.zoom = undefined
        if (next.torch !== undefined) controls.torch = undefined
        if (next.focusMode) controls.focus = false
      }
      update({ ...controls })
    }
    busy = false
  }
  if (automatic) void apply({ focusMode: 'continuous' })
  if (controls.torch !== undefined && settings.torch) void apply({ torch: false })
  return {
    flash: () => void apply({ torch: !controls.torch }),
    zoom(value: number) {
      if (!range || controls.zoom === undefined) return
      const { min, max, step } = range
      const snapped = step ? min + Math.round((value - min) / step) * step : value
      void apply({ zoom: Math.max(min, Math.min(max, snapped)) })
    },
    focus(video: HTMLVideoElement, clientX: number, clientY: number) {
      if (!controls.focus || !video.videoWidth || !video.videoHeight) return
      // Translate through the viewfinder's cover crop and 50% 48% object position.
      const rect = video.getBoundingClientRect()
      const scale = Math.max(rect.width / video.videoWidth, rect.height / video.videoHeight)
      const width = video.videoWidth * scale
      const height = video.videoHeight * scale
      const x = (clientX - rect.left + (width - rect.width) * crop.x) / width
      const y = (clientY - rect.top + (height - rect.height) * crop.y) / height
      void apply({ focusMode: automatic ? 'continuous' : 'single-shot', pointsOfInterest: [{ x, y }] })
    },
  }
}

export function useCamera(enabled = true) {
  const video = useRef<HTMLVideoElement>(null)
  const actions = useRef<ReturnType<typeof controlsFor> | null>(null)
  const [controls, setControls] = useState<Controls>({})
  const [state, setState] = useState<CameraState>('opening')
  const [attempt, retry] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const element = video.current!
    let generation = 0
    function release() {
      generation++
      actions.current = null
      if (element.srcObject) stop(element.srcObject as MediaStream)
      element.srcObject = null
    }
    async function open() {
      release()
      setState('opening')
      setControls({})
      if (document.hidden) return
      if (
        !navigator.mediaDevices?.getUserMedia ||
        navigator.mediaDevices.getSupportedConstraints?.().facingMode === false
      )
        return setState('unsupported')
      const current = generation
      function fail(reason: CameraState) {
        if (generation !== current) return
        release()
        setState(reason)
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: 'environment' } },
          audio: false,
        })
        if (current !== generation) return stop(stream)
        element.srcObject = stream
        const [track] = stream.getVideoTracks()
        if (!track || track.readyState !== 'live' || track.getSettings().facingMode !== 'environment') {
          return fail('unsupported')
        }
        track.onended = () => fail('interrupted')
        await element.play()
        if (current !== generation) return
        setState('live')
        actions.current = controlsFor(track, (value) => {
          if (current === generation) setControls(value)
        })
      } catch (error) {
        if (current !== generation) return
        const name = error instanceof Error ? error.name : ''
        fail(
          ['NotAllowedError', 'SecurityError'].includes(name)
            ? 'denied'
            : ['NotFoundError', 'OverconstrainedError', 'NotSupportedError'].includes(name)
              ? 'unsupported'
              : 'interrupted',
        )
      }
    }
    void open()
    document.addEventListener('visibilitychange', open)
    window.addEventListener('pagehide', release)
    return () => {
      document.removeEventListener('visibilitychange', open)
      window.removeEventListener('pagehide', release)
      release()
    }
  }, [attempt, enabled])
  return { video, controls, state, actions, retry: () => retry((n) => n + 1) }
}
