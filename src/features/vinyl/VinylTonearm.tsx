import {useEffect, useRef, useState, useSyncExternalStore, type PointerEvent} from 'react'
import {usePlayerStore, type PlaybackStatus} from '../player/playerStore'

const pivot = {x: 352, y: 33}
const tip = {x: 263, y: 336}
const disc = {x: 188, y: 212, r: 188}
const parked = -20
const lastGroove = 24
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const engaged = (status: PlaybackStatus) => status === 'playing' || status === 'buffering' || status === 'resolving'
const noSubscription = () => () => undefined
const wholeSecond = () => Math.floor(usePlayerStore.getState().progressSeconds)
export function vinylArmTip(angle: number) {
  const radians = (angle * Math.PI) / 180
  const dx = tip.x - pivot.x,
    dy = tip.y - pivot.y
  return {x: pivot.x + dx * Math.cos(radians) - dy * Math.sin(radians), y: pivot.y + dx * Math.sin(radians) + dy * Math.cos(radians)}
}
export function vinylArmOnDisc(angle: number) {
  const point = vinylArmTip(angle)
  return Math.hypot(point.x - disc.x, point.y - disc.y) <= disc.r - 4
}
export function vinylArmAngle(progress: number, playing: boolean) {
  return playing ? clamp(progress, 0, 1) * lastGroove : parked
}
const polar = (x: number, y: number) => (Math.atan2(y - pivot.y, x - pivot.x) * 180) / Math.PI
const angleDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180
type ArmDrag = {pointer: number; startPolar: number; startAngle: number; angle: number; trackId: string; x: number; y: number; moved: boolean}
const transform = (angle: number) => `rotate(${angle} 352 33)`

/** Only the stylus hit region owns the drag. During the drag we update its SVG
 * transform directly; native audio remains unchanged until a deliberate release. */
export function VinylTonearm({active}: Readonly<{active: boolean}>) {
  const trackId = usePlayerStore(s => s.current?.id)
  const status = usePlayerStore(s => s.status)
  const duration = usePlayerStore(s => s.durationSeconds)
  const [dragging, setDragging] = useState(false)
  const seconds = useSyncExternalStore(active && !dragging ? usePlayerStore.subscribe : noSubscription, wholeSecond)
  const svg = useRef<SVGSVGElement>(null)
  const arm = useRef<SVGGElement>(null)
  const drag = useRef<ArmDrag | undefined>(undefined)
  const currentAngle = vinylArmAngle(duration > 0 ? seconds / duration : 0, engaged(status))
  const angle = drag.current?.angle ?? currentAngle
  function reset() {
    drag.current = undefined
    if (arm.current) {
      arm.current.style.removeProperty('transition')
      arm.current.setAttribute('transform', transform(currentAngle))
    }
    setDragging(false)
  }
  useEffect(() => {
    if (!active || (drag.current && drag.current.trackId !== trackId)) reset()
  }, [active, trackId])
  function point(event: PointerEvent<SVGCircleElement>) {
    const bounds = svg.current?.getBoundingClientRect()
    if (!bounds?.width || !bounds.height) return null
    return {x: ((event.clientX - bounds.left) * 400) / bounds.width, y: ((event.clientY - bounds.top) * 400) / bounds.height}
  }
  function down(event: PointerEvent<SVGCircleElement>) {
    if (!active || !trackId || drag.current || event.button !== 0 || event.isPrimary === false) return
    const mapped = point(event)
    if (!mapped) return
    event.stopPropagation()
    if (event.cancelable) event.preventDefault()
    drag.current = {pointer: event.pointerId, startPolar: polar(mapped.x, mapped.y), startAngle: currentAngle, angle: currentAngle, trackId, x: event.clientX, y: event.clientY, moved: false}
    if (arm.current) arm.current.style.transition = 'none'
    setDragging(true)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      /* Safari may cancel during an orientation change. */
    }
  }
  function move(event: PointerEvent<SVGCircleElement>) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    event.stopPropagation()
    if (event.cancelable) event.preventDefault()
    const mapped = point(event)
    if (!mapped) return
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 7) current.moved = true
    current.angle = clamp(current.startAngle + angleDelta(current.startPolar, polar(mapped.x, mapped.y)), parked, lastGroove)
    arm.current?.setAttribute('transform', transform(current.angle))
  }
  function finish(event: PointerEvent<SVGCircleElement>, cancelled = false) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    event.stopPropagation()
    if (event.cancelable) event.preventDefault()
    if (!cancelled) move(event)
    const state = usePlayerStore.getState()
    const desired = vinylArmOnDisc(current.angle)
    const shouldToggle = !cancelled && current.moved && active && state.current?.id === current.trackId && engaged(state.status) !== desired
    if (arm.current) arm.current.style.removeProperty('transition')
    // The transport handler owns status and preserves position. Never perform a seek.
    reset()
    if (shouldToggle) void state.toggle()
  }
  return (
    <svg ref={svg} className="vinyl-tonearm" viewBox="0 0 400 400" aria-hidden="true">
      <defs>
        <linearGradient id="vinyl-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#33363a" />
          <stop offset=".34" stopColor="#f3f0e9" />
          <stop offset=".53" stopColor="#92979b" />
          <stop offset=".78" stopColor="#525559" />
          <stop offset="1" stopColor="#c0c1bd" />
        </linearGradient>
        <radialGradient id="vinyl-pivot">
          <stop stopColor="#ced1d3" />
          <stop offset=".35" stopColor="#8e9092" />
          <stop offset=".72" stopColor="#424548" />
          <stop offset="1" stopColor="#aeb1b2" />
        </radialGradient>
      </defs>
      <circle cx="352" cy="33" r="28" fill="#07090b" stroke="#37393c" strokeWidth="1.5" />
      <g ref={arm} className="vinyl-arm-motion" data-dragging={dragging} transform={transform(angle)}>
        <path d="M352 34 C327 104 363 172 337 232 Q321 263 288 294" stroke="#070809" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d="M352 34 C327 104 363 172 337 232 Q321 263 288 294" stroke="url(#vinyl-metal)" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M284 286 L302 298 L277 328 L259 315 Z" fill="url(#vinyl-metal)" stroke="#54585a" strokeWidth="1" />
        <path d="M259 315 L271 325 L263 336 L253 328 Z" fill="#a6793f" stroke="#e7be7b" strokeWidth="1.8" />
        {trackId && <circle className="vinyl-arm-grip" data-swipe-cover cx="269" cy="321" r="27" fill="transparent" onPointerDown={down} onPointerMove={move} onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)} />}
      </g>
      <circle cx="352" cy="33" r="25" fill="url(#vinyl-pivot)" stroke="#c4c6c5" strokeWidth="1.2" />
      <path d="M352 9 V57 M328 33 H376 M335 16 L369 50 M369 16 L335 50" stroke="#f4f5f4" strokeOpacity=".09" />
    </svg>
  )
}

/** Only a deliberate horizontal drag on the record, never the stylus or other controls, changes track. */
export function vinylRecordDirection(dx: number, dy: number) {
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return 0
  return dx < 0 ? 1 : -1
}
export function useVinylRecordSwipe(active: boolean) {
  const press = useRef<{pointer: number; x: number; y: number; trackId: string; locked?: boolean} | undefined>(undefined)
  useEffect(() => {
    if (!active) press.current = undefined
  }, [active])
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const state = usePlayerStore.getState()
      const target = event.target
      if (!active || !state.current || event.button !== 0 || event.isPrimary === false || !(target instanceof Element) || !target.closest('.vinyl-record') || target.closest('.vinyl-arm-grip')) return
      press.current = {pointer: event.pointerId, x: event.clientX, y: event.clientY, trackId: state.current.id}
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const p = press.current
      if (!p || p.pointer !== event.pointerId) return
      const dx = event.clientX - p.x,
        dy = event.clientY - p.y
      if (!p.locked) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return
        if (Math.abs(dy) >= Math.abs(dx)) {
          press.current = undefined
          return
        }
        p.locked = true
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId)
        } catch {
          /* implicit pointer capture may be lost */
        }
      }
      if (event.cancelable) event.preventDefault()
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const p = press.current
      if (!p || p.pointer !== event.pointerId) return
      press.current = undefined
      const state = usePlayerStore.getState()
      if (!active || !p.locked || state.current?.id !== p.trackId) return
      const direction = vinylRecordDirection(event.clientX - p.x, event.clientY - p.y)
      if (direction > 0) void state.next()
      else if (direction < 0) void state.previous()
    },
    onPointerCancel() {
      press.current = undefined
    },
    onLostPointerCapture() {
      press.current = undefined
    }
  }
}
