import {useEffect, useRef, type MouseEvent, type PointerEvent} from 'react'
import {flushSync} from 'react-dom'
import {edgeBackTiming, navigationSwipeDirection, swipeAxis} from '../../shared/gestureRelease'
import {hasActiveOverlay} from '../../shared/overlayStack'

export type VinylDeckSide = 'player' | 'shelf'
type Press = {id: number; side: VinylDeckSide; x: number; y: number; time: number; width: number; locked: boolean; offset: number}
type Options = {side: VinylDeckSide; enabled: boolean; reveal: (preview: boolean) => void; commit: (side: VinylDeckSide) => void}

const base = (side: VinylDeckSide, width: number) => (side === 'player' ? 0 : -width)
const towardShelf = (side: VinylDeckSide, dx: number) => (side === 'player' ? dx < 0 : dx > 0)
export function vinylDeckOffset(side: VinylDeckSide, dx: number, width: number) {
  return Math.min(0, Math.max(-width, base(side, width) + dx))
}
export function vinylDeckRelease(side: VinylDeckSide, dx: number, elapsed: number, width: number): VinylDeckSide {
  if (towardShelf(side, dx) && navigationSwipeDirection(dx, elapsed, false, width)) return side === 'player' ? 'shelf' : 'player'
  return side
}

function controlOwnsTouch(target: Element, side: VinylDeckSide) {
  if (target.closest('[data-vinyl-swipe-block],input,textarea,select,[contenteditable],[role="slider"],.vinyl-progress,a[href],summary,[inert]')) return true
  const button = target.closest('button,[role="button"]')
  // A shelf record may be dragged back, but a short tap selects it and a
  // stationary hold still opens its existing removal confirmation.
  return !!button && !(side === 'shelf' && button.matches('.vinyl-shelf-record,.vinyl-result-main'))
}

const translate = (px: number) => `translate3d(${px}px,0,0)`

/** Two real panes on one compositor track. Only the direction lock and final
 * page change enter React; pointer moves paint a transform directly. */
export function useVinylHorizontalDeck(options: Options) {
  const latest = useRef(options)
  latest.current = options
  const deck = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const press = useRef<Press | undefined>(undefined)
  const animation = useRef<Animation | undefined>(undefined)
  const settling = useRef(false)
  const suppressClickUntil = useRef(0)
  const mounted = useRef(true)

  function resetVisuals() {
    const rail = track.current
    if (rail) {
      rail.style.removeProperty('transform')
      rail.style.removeProperty('will-change')
    }
  }
  function abort() {
    const moving = press.current?.locked || settling.current
    press.current = undefined
    settling.current = false
    const active = animation.current
    animation.current = undefined
    active?.cancel()
    resetVisuals()
    if (moving && mounted.current) latest.current.reveal(false)
  }
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abort()
    }
  }, [])
  useEffect(() => {
    if (!options.enabled) abort()
  }, [options.enabled])

  function widthOfDeck() {
    return deck.current?.getBoundingClientRect().width || window.innerWidth || 393
  }

  function settle(destination: VinylDeckSide, from: number, width: number, velocity = 0) {
    const rail = track.current
    if (!rail) return
    const to = base(destination, width)
    settling.current = true
    rail.style.transform = translate(from)
    rail.style.willChange = 'transform'
    const complete = () => {
      if (!mounted.current || !settling.current) return
      settling.current = false
      const active = animation.current
      animation.current = undefined
      // Commit the new accessibility/visibility state before releasing the
      // final animation transform so no stale page flashes on screen.
      flushSync(() => {
        latest.current.commit(destination)
        latest.current.reveal(false)
      })
      resetVisuals()
      active?.cancel()
    }
    if (from === to || !rail.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      complete()
      return
    }
    try {
      const active = rail.animate([{transform: translate(from)}, {transform: translate(to)}], {...edgeBackTiming(to - from, width, velocity), fill: 'forwards'})
      animation.current = active
      void active.finished.then(
        () => {
          if (animation.current === active) complete()
        },
        () => {
          if (animation.current === active) complete()
        }
      )
    } catch {
      complete()
    }
  }

  function navigate(destination: VinylDeckSide) {
    const {side, enabled, reveal} = latest.current
    if (!enabled || side === destination || settling.current || press.current?.locked) return
    press.current = undefined
    const width = widthOfDeck()
    if (document.activeElement instanceof HTMLElement && deck.current?.contains(document.activeElement) && document.activeElement.matches('input,textarea,[contenteditable]')) document.activeElement.blur()
    flushSync(() => reveal(true))
    settle(destination, base(side, width), width)
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    const {side, enabled} = latest.current
    if (press.current && press.current.id !== event.pointerId) {
      const old = press.current
      press.current = undefined
      if (old.locked && track.current) {
        suppressClickUntil.current = performance.now() + 500
        settle(old.side, old.offset, old.width)
      }
      return
    }
    if (!enabled || settling.current || event.button !== 0 || event.isPrimary === false) return
    suppressClickUntil.current = 0
    const target = event.target
    if (!(target instanceof Element) || !event.currentTarget.contains(target) || controlOwnsTouch(target, side)) return
    const shelf = event.currentTarget.querySelector<HTMLElement>('.vinyl-shelf-page')
    if (hasActiveOverlay(side === 'shelf' ? shelf : undefined)) return
    if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input,textarea,[contenteditable]')) return
    const width = widthOfDeck()
    press.current = {id: event.pointerId, side, x: event.clientX, y: event.clientY, time: event.timeStamp, width, locked: false, offset: base(side, width)}
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = press.current
    if (!current || event.pointerId !== current.id || !track.current) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.locked) {
      const axis = swipeAxis(dx, dy)
      if (!axis) return
      if (axis === 'vertical') {
        press.current = undefined
        return
      }
      const shelf = event.currentTarget.querySelector<HTMLElement>('.vinyl-shelf-page')
      if (!towardShelf(current.side, dx) || shelf?.hasAttribute('data-vinyl-swipe-block') || hasActiveOverlay(current.side === 'shelf' ? shelf : undefined)) {
        suppressClickUntil.current = performance.now() + 500
        press.current = undefined
        return
      }
      current.locked = true
      flushSync(() => latest.current.reveal(true))
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId)
      } catch {
        // Safari can release the implicit capture during orientation changes.
      }
      track.current.style.willChange = 'transform'
    }
    if (event.cancelable) event.preventDefault()
    current.offset = vinylDeckOffset(current.side, dx, current.width)
    track.current.style.transform = translate(current.offset)
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = press.current
    if (!current || event.pointerId !== current.id) return
    press.current = undefined
    if (!current.locked) return
    suppressClickUntil.current = performance.now() + 500
    const dx = event.clientX - current.x
    const elapsed = Math.max(1, event.timeStamp - current.time)
    const destination = cancelled ? current.side : vinylDeckRelease(current.side, dx, elapsed, current.width)
    const from = cancelled ? current.offset : vinylDeckOffset(current.side, dx, current.width)
    settle(destination, from, current.width, cancelled ? 0 : dx / elapsed)
  }

  function click(event: MouseEvent<HTMLDivElement>) {
    if (settling.current || (event.detail !== 0 && performance.now() < suppressClickUntil.current)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return {
    deck,
    track,
    navigate,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: finish,
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
      onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) finish(event, true)
      },
      onClickCapture: click
    }
  }
}
