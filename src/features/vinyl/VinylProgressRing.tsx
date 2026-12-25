import {useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type KeyboardEvent} from 'react'
import {usePlayerStore} from '../player/playerStore'
import {currentPlaybackSessionKey} from '../player/playbackSession'
import {formatDuration} from '../../shared/time'

const cx = 188,
  cy = 212,
  radius = 185
const circumference = 2 * Math.PI * radius
const clamp = (value: number) => Math.max(0, Math.min(1, value))
export function vinylRingFraction(x: number, y: number) {
  const radians = Math.atan2(x - cx, cy - y)
  return (radians / (2 * Math.PI) + 1) % 1
}
const snapshot = () => usePlayerStore.getState().progressSeconds
const inactiveSubscribe = () => () => undefined
type RingDrag = {pointer: number; session: string; duration: number; fraction: number}
function endpoint(fraction: number) {
  const angle = fraction * Math.PI * 2
  return {x: cx + radius * Math.sin(angle), y: cy - radius * Math.cos(angle)}
}

/** Static ring over the spinning record. Its enlarged invisible stroke alone
 * owns seeking; dragging previews the arc and releases exactly one seek. */
export function VinylProgressRing({active}: Readonly<{active: boolean}>) {
  const duration = usePlayerStore(s => s.durationSeconds)
  const track = usePlayerStore(s => s.current?.id)
  const [dragging, setDragging] = useState(false)
  const position = useSyncExternalStore(active && !dragging ? usePlayerStore.subscribe : inactiveSubscribe, snapshot)
  const svg = useRef<SVGSVGElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const drag = useRef<RingDrag | undefined>(undefined)
  const ready = Boolean(track && Number.isFinite(duration) && duration > 0)
  const actual = ready ? clamp(position / duration) : 0
  const fraction = drag.current?.fraction ?? actual
  const tip = endpoint(fraction)
  function paint(value: number) {
    const next = endpoint(value)
    arc.current?.setAttribute('stroke-dashoffset', String(circumference * (1 - value)))
    dot.current?.setAttribute('cx', String(next.x))
    dot.current?.setAttribute('cy', String(next.y))
  }
  function clear() {
    drag.current = undefined
    setDragging(false)
    paint(actual)
  }
  useEffect(() => {
    if (!active || (drag.current && drag.current.session !== currentPlaybackSessionKey())) clear()
  }, [active, track])
  function fromPointer(event: PointerEvent<SVGCircleElement>) {
    const bounds = svg.current?.getBoundingClientRect()
    if (!bounds?.width || !bounds.height) return null
    return vinylRingFraction(((event.clientX - bounds.left) * 400) / bounds.width, ((event.clientY - bounds.top) * 400) / bounds.height)
  }
  function down(event: PointerEvent<SVGCircleElement>) {
    if (!active || !ready || drag.current || event.button !== 0 || event.isPrimary === false) return
    const value = fromPointer(event)
    if (value === null) return
    event.stopPropagation()
    if (event.cancelable) event.preventDefault()
    drag.current = {pointer: event.pointerId, session: currentPlaybackSessionKey(), duration, fraction: value}
    setDragging(true)
    paint(value)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      /* implicit capture still works on the hit stroke */
    }
  }
  function move(event: PointerEvent<SVGCircleElement>) {
    const item = drag.current
    if (!item || item.pointer !== event.pointerId) return
    event.stopPropagation()
    if (event.cancelable) event.preventDefault()
    const value = fromPointer(event)
    if (value === null) return
    item.fraction = value
    paint(value)
  }
  function finish(event: PointerEvent<SVGCircleElement>, cancelled = false) {
    const item = drag.current
    if (!item || item.pointer !== event.pointerId) return
    if (!cancelled) move(event)
    else event.stopPropagation()
    const valid = !cancelled && active && item.session === currentPlaybackSessionKey() && usePlayerStore.getState().durationSeconds === item.duration
    const seconds = item.fraction * item.duration
    clear()
    if (valid) void usePlayerStore.getState().seek(seconds)
  }
  function keyboard(event: KeyboardEvent<SVGCircleElement>) {
    if (!active || !ready) return
    const value = event.key === 'Home' ? 0 : event.key === 'End' ? duration : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? Math.min(duration, position + 5) : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? Math.max(0, position - 5) : undefined
    if (value === undefined) return
    event.preventDefault()
    void usePlayerStore.getState().seek(value)
  }
  return (
    <svg ref={svg} className="vinyl-progress-ring" viewBox="0 0 400 400" data-progress-seconds={position} data-dragging={dragging}>
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#ffffff18" strokeWidth="1.8" />
      <circle ref={arc} cx={cx} cy={cy} r={radius} fill="none" stroke="#e7b572" strokeWidth="2.8" strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - fraction)} opacity={ready ? 1 : 0} />
      <circle ref={dot} cx={tip.x} cy={tip.y} r="3.8" fill="#e7b572" opacity={ready ? 1 : 0} />
      {ready && (
        <circle
          className="vinyl-ring-grip"
          data-swipe-cover
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="transparent"
          strokeWidth="25"
          tabIndex={0}
          role="slider"
          aria-label="唱片环形进度"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.min(duration, Math.max(0, Math.round(position)))}
          aria-valuetext={`${formatDuration(position)} / ${formatDuration(duration)}`}
          onKeyDown={keyboard}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={event => finish(event)}
          onPointerCancel={event => finish(event, true)}
          onLostPointerCapture={event => finish(event, true)}
        />
      )}
    </svg>
  )
}
