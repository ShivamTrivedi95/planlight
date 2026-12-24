import type { PointerEvent as ReactPointerEvent } from 'react'

let justDragged = false
/** True once, right after a drag, so the click that ends it doesn't also open the item. */
export const wasDrag = () => justDragged

type Handlers = {
  start?: (x: number, y: number) => void
  move: (x: number, y: number) => void
  end: () => void
  cancel: () => void
  scroll: () => { x?: HTMLElement | null; y?: HTMLElement | null; padX?: number }
}

/**
 * Follows the pointer once it has moved 4px. With a finger, swiping still scrolls: hold still for a moment to pick up.
 * Escape cancels. Scrolls the given boxes when held near their edges.
 */
export function startDrag(e: ReactPointerEvent, on: Handlers) {
  if (e.button !== 0) return
  const finger = e.pointerType === 'touch'
  const target = e.currentTarget as HTMLElement
  const from = { x: e.clientX, y: e.clientY }
  let at = from
  let going = false
  let frame = 0
  const pull = (p: number, lo: number, hi: number) => (p < lo + 40 ? Math.max((p - lo - 40) / 3, -14) : p > hi - 40 ? Math.min((p - hi + 40) / 3, 14) : 0)
  const tick = () => {
    const s = on.scroll()
    let moved = false
    if (s.x) {
      const r = s.x.getBoundingClientRect()
      const was = s.x.scrollLeft
      s.x.scrollLeft += pull(at.x, r.left + (s.padX ?? 0), r.right)
      moved ||= was !== s.x.scrollLeft
    }
    if (s.y) {
      const r = s.y.getBoundingClientRect()
      const was = s.y.scrollTop
      s.y.scrollTop += pull(at.y, r.top, r.bottom)
      moved ||= was !== s.y.scrollTop
    }
    if (moved) on.move(at.x, at.y)
    frame = requestAnimationFrame(tick)
  }
  const begin = () => {
    going = true
    document.body.classList.add('dragging')
    if (finger) navigator.vibrate?.(8)
    on.start?.(from.x, from.y)
    on.move(at.x, at.y)
    frame = requestAnimationFrame(tick)
  }
  const hold = finger ? setTimeout(begin, 380) : undefined
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    at = { x: ev.clientX, y: ev.clientY }
    if (going) return on.move(at.x, at.y)
    const far = Math.hypot(at.x - from.x, at.y - from.y)
    if (finger ? far > 8 : far >= 4) finger ? stop(false) : begin()
  }
  // Once picked up, the finger drags instead of scrolling.
  const still = (ev: TouchEvent) => { if (going) ev.preventDefault() }
  const stop = (keep: boolean) => {
    clearTimeout(hold)
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    target.removeEventListener('touchmove', still)
    document.body.classList.remove('dragging')
    if (!going) return
    justDragged = true
    setTimeout(() => (justDragged = false), finger ? 60 : 0)
    if (keep) on.end()
    else on.cancel()
  }
  const up = () => stop(true)
  const cancel = () => stop(false)
  const key = (ev: KeyboardEvent) => {
    if (!going) return
    ev.stopPropagation()
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    stop(false)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
  if (finger) target.addEventListener('touchmove', still, { passive: false })
}

/** Holding a finger still on something. Used where there is nothing to drag. */
export function onHold(e: ReactPointerEvent, run: () => void) {
  if (e.pointerType !== 'touch') return
  startDrag(e, { move() {}, end() {}, cancel() {}, scroll: () => ({}), start: run })
}
