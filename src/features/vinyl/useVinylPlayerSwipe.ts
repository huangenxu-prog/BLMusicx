import {useRef} from 'react'
import {usePlayerStore} from '../player/playerStore'
import {useVinylHorizontalSwipe} from './useVinylHorizontalSwipe'

/** One full-player swipe owner. The physical tonearm, radial seek, queue and
 * explicit buttons still own their original input. */
export function useVinylPlayerSwipe(active: boolean, trackId: string | undefined, onShelf: () => void, onSettings: () => void) {
  const suppressTap = useRef(false)
  const handlers = useVinylHorizontalSwipe<HTMLElement>({
    active,
    identity: trackId ?? '',
    axis: 'both',
    canStart: target => target instanceof Element && !target.closest('.vinyl-arm-grip,.vinyl-ring-grip,.vinyl-pivot-queue,.vinyl-inline-queue,.vinyl-transport-accessible,button:not(.vinyl-lyrics),input,select,textarea,[role="slider"]'),
    onPress: () => { suppressTap.current = false },
    onDrag: () => { suppressTap.current = true },
    onSwipe: (direction, axis) => {
      suppressTap.current = true
      if (axis === 'horizontal') {
        if (direction < 0) onShelf()
        else onSettings()
      } else {
        const state = usePlayerStore.getState()
        if (!trackId || state.current?.id !== trackId) return
        if (direction > 0) void state.next()
        else void state.previous()
      }
    }
  })
  return {handlers, suppressTap}
}
