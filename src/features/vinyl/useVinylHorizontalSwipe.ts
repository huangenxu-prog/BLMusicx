import {useEffect, useRef, type PointerEvent, type TouchEvent} from 'react'

export function vinylHorizontalDirection(dx: number, dy: number) {
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return 0
  return dx < 0 ? 1 : -1
}

type Press = {source: 'touch' | 'pointer'; id: number; x: number; y: number; rejected: boolean; identity: string}
type Options = {
  active: boolean
  axis?: 'horizontal' | 'vertical'
  identity: string
  canStart: (target: EventTarget) => boolean
  onSwipe: (direction: number) => void
  onPress?: () => void
  onDrag?: () => void
}

/** iOS may transfer implicit pointer capture from a child and cancel the
 * pointer sequence. Native touch owns touch gestures; pointer is the fallback
 * and mouse path. Exactly one owner may commit on release. */
export function useVinylHorizontalSwipe<T extends HTMLElement>({active, axis = 'horizontal', identity, canStart, onSwipe, onPress, onDrag}: Options) {
  const press = useRef<Press | undefined>(undefined)
  useEffect(() => {
    if (!active || press.current?.identity !== identity) press.current = undefined
  }, [active, identity])
  function start(source: Press['source'], id: number, x: number, y: number, target: EventTarget) {
    if (!active || !canStart(target)) return
    if (press.current?.source === 'touch') return
    press.current = {source, id, x, y, rejected: false, identity}
    onPress?.()
  }
  function move(source: Press['source'], id: number, x: number, y: number) {
    const p = press.current
    if (!p || p.source !== source || p.id !== id) return false
    const dx = x - p.x, dy = y - p.y
    if (Math.hypot(dx, dy) > 12) onDrag?.()
    const main = axis === 'horizontal' ? dx : dy, cross = axis === 'horizontal' ? dy : dx
    if (Math.abs(cross) >= 10 && Math.abs(cross) > Math.abs(main)) p.rejected = true
    return !p.rejected && Math.abs(main) >= 10
  }
  function finish(source: Press['source'], id: number, x: number, y: number, cancelled = false) {
    const p = press.current
    if (!p || p.source !== source || p.id !== id) return
    press.current = undefined
    const dx = x - p.x, dy = y - p.y
    if (cancelled || Math.hypot(dx, dy) > 12) onDrag?.()
    if (cancelled || p.rejected || !active || p.identity !== identity) return
    const direction = axis === 'horizontal' ? vinylHorizontalDirection(dx, dy) : vinylHorizontalDirection(dy, dx)
    if (direction) onSwipe(direction)
  }
  function touch(event: TouchEvent<T>, id: number) {
    return Array.from(event.changedTouches).find(item => item.identifier === id)
  }
  return {
    onPointerDown(event: PointerEvent<T>) {
      if (event.button !== 0 || event.isPrimary === false) return
      start('pointer', event.pointerId, event.clientX, event.clientY, event.target)
      if (event.pointerType !== 'touch' && press.current?.source === 'pointer') {
        try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* optional capture */ }
      }
    },
    onPointerMove(event: PointerEvent<T>) {
      if (move('pointer', event.pointerId, event.clientX, event.clientY) && event.cancelable) event.preventDefault()
    },
    onPointerUp(event: PointerEvent<T>) { finish('pointer', event.pointerId, event.clientX, event.clientY) },
    onPointerCancel(event: PointerEvent<T>) { finish('pointer', event.pointerId, event.clientX, event.clientY, true) },
    onLostPointerCapture(event: PointerEvent<T>) {
      if (event.target === event.currentTarget && event.pointerType !== 'touch') finish('pointer', event.pointerId, event.clientX, event.clientY, true)
    },
    onTouchStart(event: TouchEvent<T>) {
      if (event.touches.length !== 1) { press.current = undefined; onDrag?.(); return }
      const p = event.changedTouches[0]
      if (p) start('touch', p.identifier, p.clientX, p.clientY, event.target)
    },
    onTouchMove(event: TouchEvent<T>) {
      const p = press.current
      if (p?.source !== 'touch') return
      if (event.touches.length !== 1) { press.current = undefined; onDrag?.(); return }
      const item = touch(event, p.id)
      if (item) move('touch', p.id, item.clientX, item.clientY)
    },
    onTouchEnd(event: TouchEvent<T>) {
      const p = press.current
      if (p?.source !== 'touch') return
      const item = touch(event, p.id)
      if (item) finish('touch', p.id, item.clientX, item.clientY)
    },
    onTouchCancel() {
      if (press.current?.source === 'touch') { press.current = undefined; onDrag?.() }
    }
  }
}
