/*
  Everything that moves. Two cases:
  - glide: something changed inside a view, so items slide from their old place to their new one.
  - travel: the view changed. A stand-in for each item morphs from its old shape (say a row) into its new one (a bar),
    while the new view fades in underneath. Starting again halfway picks up from wherever the stand-ins are.

  Markup contract: [data-item=id] around each item, [data-shape] on the part that is "the thing", [data-title] on its name,
  [data-name] as the fallback when the shape is out of sight. Scrollers carry data-sy / data-sx, with the size of
  whatever sticks to their top / left edge as the value.
*/

type Look = { x: number; y: number; w: number; h: number; bg: string; border: string; radius: string; title: DOMRect | null; color: string; text: string }
export type Snapshot = Map<number, Look>
type Flight = { layer: HTMLElement; parts: Map<number, { box: HTMLElement; label: HTMLElement }>; hidden: HTMLElement[]; done: () => void }

export const settings = { travel: true, slow: false }
const MOST = 40
const EASE = 'cubic-bezier(0.3, 0.9, 0.25, 1)'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const pace = (ms: number) => (settings.slow ? ms * 6 : ms)

let flight: Flight | null = null
export const lastTravel = { items: 0, ms: 0 }

export const itemEl = (id: number) => document.querySelector<HTMLElement>(`[data-item="${id}"]`)

function bounds(el: HTMLElement) {
  const sy = el.closest<HTMLElement>('[data-sy]')
  const sx = el.closest<HTMLElement>('[data-sx]')
  const y = sy?.getBoundingClientRect()
  const x = sx?.getBoundingClientRect()
  return {
    sy, sx,
    top: y ? y.top + Number(sy!.dataset.sy) : 0,
    bottom: y ? y.top + sy!.clientHeight : innerHeight,
    left: x ? x.left + Number(sx!.dataset.sx) : 0,
    right: x ? x.left + sx!.clientWidth : innerWidth,
  }
}

/** The part of an item someone would point at right now, or null if it's off screen. */
function shapeOf(el: HTMLElement): HTMLElement | null {
  const b = bounds(el)
  const row = el.getBoundingClientRect()
  if (row.bottom <= b.top || row.top >= b.bottom) return null
  const shape = el.matches('[data-shape]') ? el : el.querySelector<HTMLElement>('[data-shape]')
  if (shape) {
    const r = shape.getBoundingClientRect()
    if (r.right > b.left + 6 && r.left < b.right - 6) return shape
  }
  return el.querySelector<HTMLElement>('[data-name]')
}

function look(el: HTMLElement, titleEl: HTMLElement | null): Look {
  const r = el.getBoundingClientRect()
  const s = getComputedStyle(el)
  const t = titleEl?.getBoundingClientRect() ?? null
  return {
    x: r.left, y: r.top, w: r.width, h: r.height, bg: s.backgroundColor, border: s.borderTopColor, radius: s.borderTopLeftRadius,
    title: t, color: titleEl ? getComputedStyle(titleEl).color : s.color, text: titleEl?.textContent ?? '',
  }
}

export function capture(): Snapshot {
  const out: Snapshot = new Map()
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) {
    const id = Number(el.dataset.item)
    const inAir = flight?.parts.get(id)
    if (inAir) {
      out.set(id, look(inAir.box, inAir.label))
      continue
    }
    const shape = shapeOf(el)
    if (shape) out.set(id, look(shape, shape.querySelector<HTMLElement>('[data-title]')))
  }
  return out
}

export function stopTravel() {
  if (!flight) return
  const f = flight
  flight = null
  f.layer.remove()
  for (const el of f.hidden) el.removeAttribute('data-flying')
}

export function travel(from: Snapshot, stage: HTMLElement, anchor: number | null) {
  const began = performance.now()
  lastTravel.items = 0
  stopTravel()
  if (!settings.travel) return
  const view = stage.firstElementChild as HTMLElement
  if (reduced()) {
    view.animate({ opacity: [0, 1] }, 120)
    return
  }
  const area = stage.getBoundingClientRect()
  const middle = (anchor !== null && from.get(anchor)?.y) || area.top + area.height / 2
  const shared: { id: number; a: Look; b: Look; shape: HTMLElement }[] = []
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) {
    const id = Number(el.dataset.item)
    const a = from.get(id)
    const shape = a && shapeOf(el)
    if (a && shape) shared.push({ id, a, shape, b: look(shape, shape.querySelector<HTMLElement>('[data-title]')) })
  }
  shared.sort((p, q) => Math.abs(p.a.y - middle) - Math.abs(q.a.y - middle))
  shared.length = Math.min(shared.length, MOST)

  const timing: KeyframeAnimationOptions = { duration: pace(280), easing: EASE, fill: 'both' }
  view.animate({ opacity: [0, 1] }, { duration: pace(200), easing: 'ease-out' })
  if (!shared.length) return

  const layer = document.createElement('div')
  layer.className = 'travel'
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, { left: `${area.left}px`, top: `${area.top}px`, width: `${area.width}px`, height: `${area.height}px` })
  const parts: Flight['parts'] = new Map()
  const anims: Animation[] = []
  for (const { id, a, b, shape } of shared) {
    const box = document.createElement('div')
    const label = document.createElement('span')
    box.append(label)
    label.textContent = b.text || a.text
    if (id === anchor) { box.style.zIndex = '1'; box.className = 'lit' }
    const at = (l: Look) => ({
      transform: `translate(${l.x - area.left}px, ${l.y - area.top}px)`, width: `${l.w}px`, height: `${l.h}px`,
      backgroundColor: l.bg, borderColor: l.border, borderRadius: l.radius,
    })
    // A name that isn't drawn at one end sits where the shape's own padding would put it.
    const name = (l: Look) => ({
      transform: `translate(${(l.title?.left ?? l.x + 9) - l.x - 1}px, ${(l.title?.top ?? l.y + (l.h - 18) / 2) - l.y - 1}px)`,
      width: `${l.title?.width || 240}px`, color: l.color, opacity: l.title ? 1 : 0,
    })
    anims.push(box.animate([at(a), at(b)], timing))
    label.animate([name(a), name(b)], timing)
    layer.append(box)
    parts.set(id, { box, label })
    shape.setAttribute('data-flying', '')
  }
  document.body.append(layer)
  const mine: Flight = { layer, parts, hidden: shared.map((s) => s.shape), done: stopTravel }
  flight = mine
  anims[0].onfinish = () => {
    if (flight !== mine) return
    flight = null
    for (const el of mine.hidden) {
      el.removeAttribute('data-flying')
      el.animate({ opacity: [0, 1] }, { duration: pace(90) })
    }
    layer.animate({ opacity: [1, 0] }, { duration: pace(90), fill: 'forwards' }).onfinish = () => layer.remove()
  }
  lastTravel.items = shared.length
  lastTravel.ms = performance.now() - began
}

/** Slides items from where they were. Used after an edit, a drop or an undo. */
export function glide(from: Snapshot) {
  if (reduced()) return
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) {
    const a = from.get(Number(el.dataset.item))
    if (!a) continue
    const shape = shapeOf(el)
    if (!shape || shape.hasAttribute('data-name')) continue
    const r = shape.getBoundingClientRect()
    const dx = a.x - r.left
    const dy = a.y - r.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
    shape.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: pace(240), easing: EASE })
  }
}

/** Scrolls an item into sight, moving as little as possible. With `y`, tries to put it at that height on screen. */
export function reveal(id: number, y?: number) {
  const el = itemEl(id)
  if (!el) return false
  const b = bounds(el)
  const r = el.getBoundingClientRect()
  const top = b.top + 8
  const bottom = b.bottom - 12
  if (b.sy) {
    const want = Math.max(top, Math.min(y ?? r.top, bottom - r.height))
    b.sy.scrollTop += r.top - want
  }
  const shape = el.matches('[data-shape]') ? el : el.querySelector<HTMLElement>('[data-shape]')
  if (b.sx && shape) {
    const s = shape.getBoundingClientRect()
    if (s.left < b.left + 8 || Math.min(s.right, s.left + 160) > b.right - 8) b.sx.scrollLeft += s.left - (b.left + (b.right - b.left) * 0.2)
  }
  return true
}

export function flash(ids: Iterable<number>) {
  for (const id of ids) {
    const el = itemEl(id)
    const shape = el && shapeOf(el)
    shape?.animate({ boxShadow: ['0 0 0 2px var(--accent)', '0 0 0 2px transparent'] }, { duration: 900, easing: 'ease-in' })
  }
}
