import {useEffect, useRef} from 'react'
import {usePlayerStore} from '../player/playerStore'

/** Hardware-composited transform driven by the native audio clock. No CSS
 * animation timeline (some WebKit configurations stop these animations).
 * Limit the small DOM-only updates to 30 Hz while visible and playing. */
export function useVinylRotation(active: boolean) {
  const surface = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = surface.current
    if (!active || !node) return
    let timer: ReturnType<typeof setInterval> | undefined
    let seconds = 0
    let anchor = performance.now()
    let rate = 1
    let advancing = false
    let duration = 0
    function paint() {
      if (!node) return
      const increment = advancing ? Math.min(0.75, Math.max(0, (performance.now() - anchor) / 1000)) * rate : 0
      const position = duration > 0 ? Math.min(duration, seconds + increment) : seconds + increment
      node.style.transform = `rotate(${position * 30}deg)`
    }
    function synchronize() {
      const state = usePlayerStore.getState()
      const next = Number.isFinite(state.progressSeconds) ? Math.max(0, state.progressSeconds) : 0
      const nextAdvancing = state.status === 'playing'
      if (seconds !== next || advancing !== nextAdvancing) anchor = performance.now()
      seconds = next
      duration = state.durationSeconds
      advancing = nextAdvancing
      rate = Number.isFinite(state.rate) && state.rate > 0 ? state.rate : 1
      if (advancing && timer === undefined) timer = setInterval(paint, 34)
      else if (!advancing && timer !== undefined) { clearInterval(timer); timer = undefined }
      paint()
    }
    synchronize()
    const unsubscribe = usePlayerStore.subscribe(synchronize)
    return () => {
      unsubscribe()
      if (timer !== undefined) clearInterval(timer)
    }
  }, [active])
  return surface
}
