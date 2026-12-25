import {useEffect, useRef, type PointerEvent} from 'react'

export function vinylHorizontalDirection(dx: number, dy: number) {
  if (Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.15) return 0
  return dx < 0 ? 1 : -1
}

type Press = {source: 'touch' | 'pointer'; id: number; x: number; y: number; identity: string}
type Options = {
  active: boolean
  axis?: 'horizontal' | 'vertical' | 'both'
  identity: string
  canStart: (target: EventTarget) => boolean
  onSwipe: (direction: number, axis: 'horizontal' | 'vertical') => void
  onPress?: () => void
  onDrag?: () => void
}

/** Native non-passive touchmove prevents WKWebView from stealing a drag for
 * its own scrolling. Use the complete displacement at release, not a noisy
 * first movement. Only an active surface owns a touch; clicks remain taps. */
export function useVinylHorizontalSwipe<T extends HTMLElement>(options: Options) {
  const surface = useRef<T>(null)
  const latest = useRef(options)
  latest.current = options
  const press = useRef<Press | undefined>(undefined)
  const settleTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  useEffect(() => {
    if (!options.active || press.current?.identity !== options.identity) { press.current = undefined; clearPreview() }
  }, [options.active, options.identity])

  function clearPreview() {
    if (settleTimer.current !== undefined) { clearInterval(settleTimer.current); settleTimer.current = undefined }
    const node = surface.current
    node?.removeAttribute('data-vinyl-dragging')
    node?.style.removeProperty('--vinyl-swipe-x')
    node?.style.removeProperty('--vinyl-swipe-y')
  }
  function settlePreview() {
    const node = surface.current
    if (!node) return
    const x = parseFloat(node.style.getPropertyValue('--vinyl-swipe-x')) || 0
    const y = parseFloat(node.style.getPropertyValue('--vinyl-swipe-y')) || 0
    if (!x && !y) { clearPreview(); return }
    if (settleTimer.current !== undefined) clearInterval(settleTimer.current)
    node.removeAttribute('data-vinyl-dragging')
    const startTime = performance.now()
    settleTimer.current = setInterval(() => {
      const p = Math.min(1, (performance.now() - startTime) / 140)
      if (p >= 1) { clearPreview(); return }
      const remainder = (1 - p) ** 2
      node.style.setProperty('--vinyl-swipe-x', `${x * remainder}px`)
      node.style.setProperty('--vinyl-swipe-y', `${y * remainder}px`)
    }, 16)
  }
  function preview(dx: number, dy: number) {
    const node = surface.current
    const axis = latest.current.axis
    const vertical = axis === 'vertical' || (axis === 'both' && Math.abs(dy) > Math.abs(dx))
    const main = vertical ? dy : dx
    const cross = vertical ? dx : dy
    if (!node || Math.abs(main) < Math.abs(cross) || Math.abs(main) < 7) return
    node.setAttribute('data-vinyl-dragging', '')
    // Follow the finger directly over the active surface, bounded to avoid
    // overlapping the other gesture area. No React rerender per movement.
    const limit = (vertical ? node.clientHeight : node.clientWidth) || 100
    const offset = Math.max(-limit, Math.min(limit, main))
    node.style.removeProperty(vertical ? '--vinyl-swipe-x' : '--vinyl-swipe-y')
    node.style.setProperty(vertical ? '--vinyl-swipe-y' : '--vinyl-swipe-x', `${offset}px`)
  }

  function start(source: Press['source'], id: number, x: number, y: number, target: EventTarget) {
    const o = latest.current
    if (!o.active || !o.canStart(target)) {
      if (press.current?.source !== 'touch') press.current = undefined
      clearPreview()
      return
    }
    if (press.current?.source === 'touch') return
    clearPreview()
    press.current = {source, id, x, y, identity: o.identity}
    o.onPress?.()
  }
  function moved(source: Press['source'], id: number, x: number, y: number) {
    const p = press.current
    if (!p || p.source !== source || p.id !== id) return false
    const realMove = Math.hypot(x - p.x, y - p.y) >= 7
    if (realMove) { latest.current.onDrag?.(); preview(x - p.x, y - p.y) }
    return realMove
  }
  function finish(source: Press['source'], id: number, x: number, y: number, cancelled = false) {
    const p = press.current
    if (!p || p.source !== source || p.id !== id) return false
    press.current = undefined
    settlePreview()
    const o = latest.current
    const dx = x - p.x, dy = y - p.y
    const wasDrag = Math.hypot(dx, dy) >= 7
    if (cancelled || wasDrag) o.onDrag?.()
    if (cancelled || !o.active || p.identity !== o.identity) return wasDrag
    const axis = o.axis === 'vertical' || (o.axis === 'both' && Math.abs(dy) > Math.abs(dx)) ? 'vertical' : 'horizontal'
    const direction = axis === 'vertical' ? vinylHorizontalDirection(dy, dx) : vinylHorizontalDirection(dx, dy)
    if (direction) o.onSwipe(direction, axis)
    return wasDrag
  }
  useEffect(() => {
    const el = surface.current
    if (!el) return
    const doc = el.ownerDocument
    const find = (event: TouchEvent, id: number) => Array.from(event.changedTouches).find(t => t.identifier === id)
    function touchStart(event: TouchEvent) {
      if (event.touches.length !== 1) { press.current = undefined; clearPreview(); latest.current.onDrag?.(); return }
      const t = event.changedTouches[0]
      if (t && event.target) start('touch', t.identifier, t.clientX, t.clientY, event.target)
    }
    function touchMove(event: TouchEvent) {
      const p = press.current
      if (p?.source !== 'touch') return
      if (event.touches.length !== 1) { press.current = undefined; clearPreview(); latest.current.onDrag?.(); return }
      const t = find(event, p.id)
      if (t && moved('touch', p.id, t.clientX, t.clientY) && event.cancelable) event.preventDefault()
    }
    function touchEnd(event: TouchEvent) {
      const p = press.current
      if (p?.source !== 'touch') return
      const t = find(event, p.id)
      if (t && finish('touch', p.id, t.clientX, t.clientY) && event.cancelable) event.preventDefault()
    }
    function touchCancel() {
      if (press.current?.source === 'touch') { press.current = undefined; clearPreview(); latest.current.onDrag?.() }
    }
    el.addEventListener('touchstart', touchStart, {passive: true})
    doc.addEventListener('touchmove', touchMove, {capture: true, passive: false})
    doc.addEventListener('touchend', touchEnd, {capture: true, passive: false})
    doc.addEventListener('touchcancel', touchCancel, {capture: true, passive: true})
    return () => {
      el.removeEventListener('touchstart', touchStart)
      doc.removeEventListener('touchmove', touchMove, true)
      doc.removeEventListener('touchend', touchEnd, true)
      doc.removeEventListener('touchcancel', touchCancel, true)
      press.current = undefined
      clearPreview()
    }
  }, [])
  return {
    ref: surface,
    onPointerDown(event: PointerEvent<T>) {
      if (event.button !== 0 || event.isPrimary === false) return
      start('pointer', event.pointerId, event.clientX, event.clientY, event.target)
      if (event.pointerType !== 'touch' && press.current?.source === 'pointer') {
        try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* optional capture */ }
      }
    },
    onPointerMove(event: PointerEvent<T>) {
      if (moved('pointer', event.pointerId, event.clientX, event.clientY) && event.cancelable) event.preventDefault()
    },
    onPointerUp(event: PointerEvent<T>) { finish('pointer', event.pointerId, event.clientX, event.clientY) },
    onPointerCancel(event: PointerEvent<T>) { finish('pointer', event.pointerId, event.clientX, event.clientY, true) },
    onLostPointerCapture(event: PointerEvent<T>) {
      if (event.target === event.currentTarget && event.pointerType !== 'touch') finish('pointer', event.pointerId, event.clientX, event.clientY, true)
    }
  }
}
