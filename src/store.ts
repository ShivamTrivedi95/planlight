import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { LAUNCH, makeItems, OWNERS, PRIORITIES, STATUSES, STATUS_NAMES, STREAMS, type Item, type Status } from './data.ts'
import { capture, flash, glide, itemEl, reveal, travel, type Snapshot } from './motion.ts'
import { shortDate, toDay } from './dates.ts'
import { isLate, parseFilter } from './query.ts'
import { reschedule, type Span } from './schedule.ts'

export const VIEWS = ['list', 'board', 'gantt'] as const
export type View = (typeof VIEWS)[number]
export type GroupBy = 'status' | 'stream' | 'owner'
export type SortBy = 'manual' | 'date' | 'priority' | 'title'
type Items = Map<number, Item>
type Change = { label: string; before: Items; after: Items }
export type Toast = { text: string; action?: { label: string; run: () => void } }
export type Field = 'status' | 'priority' | 'owner'

export type State = {
  items: Items
  view: View
  filter: string
  group: GroupBy
  sort: SortBy
  selected: ReadonlySet<number>
  focus: number | null
  /** Whether the item is open, and what opened it. */
  open: false | 'press' | 'key'
  collapsed: ReadonlySet<string>
  /** Items an edit pushed out of the filter. They stay, dimmed, until the filter changes. */
  held: ReadonlySet<number>
  past: Change[]
  future: Change[]
  /** The one menu that sets a status, priority or owner, and the thing it opened from. */
  menu: { field: Field; ids: number[]; anchor: HTMLElement } | null
  /** Shortcuts like J, S and Z. Off for people whose speech software or switches trigger them by accident. */
  letters: boolean
  guide: boolean
  /** Width of one day in the Gantt. */
  zoom: number
  critical: boolean
  /** Items close enough to the screen to be worth drawing. The rest are empty boxes of the right height. */
  near: ReadonlySet<number>
}

let state: State = {
  items: makeItems(), view: 'list', filter: '', group: 'status', sort: 'manual', selected: new Set(), focus: null, open: false,
  collapsed: new Set(), held: new Set(), past: [], future: [], menu: null, letters: true, guide: false, zoom: 14, critical: false, near: new Set(),
}
const listeners = new Set<() => void>()
export const get = () => state
export function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}
export const useStore = () =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, get)

/* What's on screen, in order. The same answer for every view. */

export type Group = { key: string; label: string; items: Item[] }
const SORTS: Record<SortBy, (a: Item, b: Item) => number> = {
  manual: (a, b) => a.order - b.order,
  date: (a, b) => (a.start ?? 1e9) + a.len - ((b.start ?? 1e9) + b.len) || a.order - b.order,
  priority: (a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || a.order - b.order,
  title: (a, b) => a.title.localeCompare(b.title),
}
export const compare = (sort: SortBy) => SORTS[sort]
const GROUPS: Record<GroupBy, readonly string[]> = { status: STATUSES, stream: STREAMS, owner: OWNERS }

export type Shown = { groups: Group[]; count: number; matches: (i: Item) => boolean; unknown: string[] }
let memo: { items: Items; filter: string; group: GroupBy; sort: SortBy; held: ReadonlySet<number>; value: Shown } | null = null
export function shown(s: State = state): Shown {
  if (memo && memo.items === s.items && memo.filter === s.filter && memo.group === s.group && memo.sort === s.sort && memo.held === s.held) return memo.value
  const { test, unknown } = parseFilter(s.filter)
  const buckets = new Map<string, Item[]>(GROUPS[s.group].map((k) => [k, []]))
  let count = 0
  for (const i of s.items.values())
    if (test(i) || s.held.has(i.id)) {
      buckets.get(i[s.group])!.push(i)
      count++
    }
  const groups = [...buckets].map(([key, items]) => ({
    key, items: items.sort(SORTS[s.sort]), label: s.group === 'status' ? STATUS_NAMES[key as Status] : key,
  }))
  const value = { groups, count, matches: test, unknown }
  memo = { items: s.items, filter: s.filter, group: s.group, sort: s.sort, held: s.held, value }
  return value
}
export const foldKey = (s: State, key: string) => `${s.group}:${key}`
/** Every item that isn't inside a folded group, top to bottom. */
export const inOrder = (s: State = state) => shown(s).groups.flatMap((g) => (s.collapsed.has(foldKey(s, g.key)) ? [] : g.items))

/* Changes. Everything goes through commit, so everything can be undone from anywhere. */

/** Set by the toast region. Messages are read out by screen readers too. */
let tell: (t: Toast) => void = () => {}
export const onSay = (f: (t: Toast) => void) => void (tell = f)
export const say = (text: string, action?: Toast['action']) => tell({ text, action })

/** Runs a change that may rebuild the item you're on, and puts keyboard focus back on it. */
function keepFocus(run: () => void) {
  const inside = !!document.activeElement?.closest('[data-item]')
  run()
  if (inside && state.focus !== null && !document.activeElement?.closest('[data-item]')) itemEl(state.focus)?.focus({ preventScroll: true })
}

function apply(rows: Items) {
  const items = new Map(state.items)
  for (const [id, i] of rows) items.set(id, i)
  const { test } = parseFilter(state.filter)
  const held = new Set(state.held)
  for (const [id, i] of rows) if (!test(i) && test(state.items.get(id)!)) held.add(id)
  set({ items, held })
}

/** `from` lets a drop start from where the pointer let go instead of the old place. */
export function commit(label: string, patches: Map<number, Partial<Item>>, from?: Snapshot) {
  const before: Items = new Map()
  const after: Items = new Map()
  for (const [id, patch] of patches) {
    const old = state.items.get(id)!
    if (!Object.entries(patch).some(([k, v]) => old[k as keyof Item] !== v)) continue
    before.set(id, old)
    after.set(id, { ...old, ...patch })
  }
  if (!after.size) return false
  const places = capture()
  for (const [id, l] of from ?? []) places.set(id, l)
  keepFocus(() => {
    flushSync(() => {
      set({ past: [...state.past, { label, before, after }], future: [] })
      apply(after)
    })
  })
  glide(places)
  return true
}

function step(back: boolean) {
  const from = back ? state.past : state.future
  const change = from.at(-1)
  if (!change) return say(back ? 'Nothing to undo' : 'Nothing to redo')
  const rows = back ? change.before : change.after
  const places = capture()
  const first = rows.has(state.focus!) ? state.focus! : [...rows.keys()][0]
  keepFocus(() => flushSync(() => {
    apply(rows)
    set({
      focus: first,
      ...drawn(first),
      past: back ? state.past.slice(0, -1) : [...state.past, change],
      future: back ? [...state.future, change] : state.future.slice(0, -1),
    })
  }))
  say(`${back ? 'Undid' : 'Redid'}: ${change.label}`, { label: back ? 'Redo' : 'Undo', run: back ? redo : undo })
  glide(places)
  reveal(first)
  flash(rows.keys())
}
export const undo = () => step(true)
export const redo = () => step(false)
const undoable = { label: 'Undo', run: undo }

// By id, so renaming it can't lose it.
const LAUNCH_ID = [...state.items.values()].find((i) => i.title === LAUNCH)!.id
export const launch = (s = state) => s.items.get(LAUNCH_ID)!
export const lateCount = (s = state) => [...s.items.values()].filter(isLate).length

export const many = (n: number) => (n === 1 ? '1 item' : `${n} items`)
/** What an action applies to: everything selected if this item is part of it, otherwise just this one. */
export const targets = (id: number) => (state.selected.has(id) ? inOrder().filter((i) => state.selected.has(i.id)).map((i) => i.id) : [id])

export function setField<K extends 'status' | 'owner' | 'priority' | 'title'>(ids: number[], field: K, value: Item[K]) {
  const name = field === 'status' ? STATUS_NAMES[value as Status] : value
  const label = field === 'title' ? 'rename' : ids.length === 1 ? `“${state.items.get(ids[0])!.title}” to ${name}` : `${many(ids.length)} to ${name}`
  if (commit(label, new Map(ids.map((id) => [id, { [field]: value }])))) if (field !== 'title') say(`Set ${label}`, undoable)
}

export function setSpans(seeds: Map<number, Span>, from?: Snapshot) {
  const moved = reschedule(state.items, seeds)
  const pushed = [...moved.keys()].filter((id) => !seeds.has(id)).length
  const first = state.items.get([...seeds.keys()][0])!
  const what = seeds.size === 1 ? `“${first.title}”` : many(seeds.size)
  const was = launch()
  if (!commit(`dates of ${what}`, moved, from)) return false
  const now = launch()
  say([`Moved ${what}`, pushed && `pushed ${many(pushed)}`, now.start !== was.start && `launch is now ${shortDate(toDay(now.start!))}`].filter(Boolean).join(', '), undoable)
  return true
}

/** Draws whatever has come near the screen. Runs before paint, so nobody sees the empty boxes. */
let placing = false
export function warm() {
  // Halfway through a switch the new view is still scrolled to the top, and drawing that part would be wasted.
  if (placing) return
  let near: Set<number> | null = null
  const edges = new Map<Element | null, [number, number]>()
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) {
    const id = Number(el.dataset.item)
    if (state.near.has(id)) continue
    const box = el.closest('[data-sy]')
    let edge = edges.get(box)
    if (!edge) {
      const r = box!.getBoundingClientRect()
      edges.set(box, (edge = [r.top - 300, r.bottom + 300]))
    }
    const r = el.getBoundingClientRect()
    if (r.bottom > edge[0] && r.top < edge[1]) (near ??= new Set(state.near)).add(id)
  }
  if (near) set({ near })
}

const drawn = (id: number) => ({ near: state.near.has(id) ? state.near : new Set([...state.near, id]) })

/* Getting around */

const stage = () => document.getElementById('stage')!

/** The item to keep your eyes on: the focused one if you can see it, otherwise whatever is nearest the top. */
function anchorIn(places: Snapshot): number | null {
  if (state.focus !== null && places.has(state.focus)) return state.focus
  let best: number | null = null
  let y = Infinity
  for (const [id, l] of places) if (l.y < y && l.y > stage().getBoundingClientRect().top + 30) [best, y] = [id, l.y]
  return best
}

export function switchView(view: View) {
  if (view === state.view) return
  const places = capture()
  const anchor = anchorIn(places)
  const keep = new Set([...state.held].filter((id) => id === state.focus || state.selected.has(id)))
  keepFocus(() => {
    placing = true
    try {
      flushSync(() => set({ view, held: keep.size === state.held.size ? state.held : keep, near: new Set(anchor === null ? [] : [anchor]) }))
      if (anchor !== null) reveal(anchor, places.get(anchor)!.y)
    } finally {
      placing = false
    }
    flushSync(warm)
  })
  travel(places, stage(), anchor)
}

export function setFilter(filter: string) {
  set({ filter, held: new Set() })
}
export function arrange(patch: Partial<Pick<State, 'group' | 'sort' | 'collapsed'>>) {
  const places = capture()
  const anchor = anchorIn(places)
  keepFocus(() => flushSync(() => set(patch)))
  if (anchor !== null) reveal(anchor, places.get(anchor)!.y)
  glide(places)
}
export function toggleFold(key: string) {
  const k = foldKey(state, key)
  const collapsed = new Set(state.collapsed)
  if (!collapsed.delete(k)) collapsed.add(k)
  arrange({ collapsed })
}

/** `land` also moves keyboard focus there, for when the keyboard is what brought you. */
export function focusItem(id: number, open = state.open, land = false) {
  flushSync(() => set({ focus: id, open, ...drawn(id) }))
  reveal(id)
  if (land) itemEl(id)?.focus({ preventScroll: true })
}
/** Jumps to an item even if the filter or a folded group hides it. */
export function goTo(id: number, open = false) {
  const item = state.items.get(id)!
  const patch: Partial<State> = {}
  if (!shown().matches(item) && !state.held.has(id)) patch.held = new Set([...state.held, id])
  const k = foldKey(state, item[state.group])
  if (state.collapsed.has(k)) patch.collapsed = new Set([...state.collapsed].filter((c) => c !== k))
  flushSync(() => set({ ...patch, focus: id, ...(open && { open: 'press' as const }), ...drawn(id) }))
  reveal(id)
  flash([id])
}

let rangeFrom: number | null = null
export function toggleSelect(id: number, range = false) {
  const selected = new Set(state.selected)
  if (range && (rangeFrom ?? state.focus) !== null) {
    const ids = inOrder().map((i) => i.id)
    const [a, b] = [ids.indexOf(rangeFrom ?? state.focus!), ids.indexOf(id)].sort((x, y) => x - y)
    for (const i of ids.slice(Math.max(a, 0), b + 1)) selected.add(i)
  } else {
    if (!selected.delete(id)) selected.add(id)
    rangeFrom = id
  }
  set({ selected, focus: id })
}

/** Shift and an arrow: selects from where you started to where you are now. */
export function extendTo(id: number) {
  if (state.focus !== null && !state.selected.has(state.focus)) rangeFrom = state.focus
  toggleSelect(id, true)
  reveal(id)
  itemEl(id)?.focus({ preventScroll: true })
}

/** Moves an item up or down inside its group. */
export function reorder(id: number, by: number) {
  if (state.sort !== 'manual') return say(`Items are sorted by ${state.sort}`, { label: 'Sort by hand', run: () => arrange({ sort: 'manual' }) })
  const item = state.items.get(id)!
  const group = shown().groups.find((g) => g.key === item[state.group])!.items
  const at = group.indexOf(item)
  const next = group[at + by]
  if (!next) return
  const beyond = group[at + by * 2]?.order ?? next.order + by
  commit(`order of “${item.title}”`, new Map([[id, { order: (next.order + beyond) / 2 }]]))
  reveal(id)
  say(`“${item.title}” is now ${at + by + 1} of ${group.length}`, undoable)
}

/** Moves an item to the group before or after its own: the neighbouring column on the board. */
export function regroup(id: number, by: number) {
  const item = state.items.get(id)!
  const { groups } = shown()
  const at = groups.findIndex((g) => g.key === item[state.group])
  const to = groups[at + by]
  if (!to) return
  if (commit(`“${item.title}” to ${to.label}`, new Map([[id, { [state.group]: to.key }]]))) say(`Moved “${item.title}” to ${to.label}`, undoable)
  goTo(id)
}

export const openMenu = (field: Field, ids: number[], anchor: Element) => set({ menu: { field, ids, anchor: anchor as HTMLElement } })


/** What a click on an item does, the same in every view. */
export function press(e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }, id: number) {
  if (e.shiftKey) toggleSelect(id, true)
  else if (e.ctrlKey || e.metaKey) toggleSelect(id)
  else focusItem(id, 'press')
}

/** Keyboard focus arrived on an item, so that's your place now. */
export const place = (id: number) => { if (state.focus !== id) set({ focus: id, ...drawn(id) }) }

/** The one item in the Tab order: your place if it's on this screen, otherwise the first item. */
export function tabStop(s: State): number | null {
  const ids = inOrder(s)
  return s.focus !== null && ids.some((i) => i.id === s.focus) ? s.focus : (ids[0]?.id ?? null)
}

export function closeItem() {
  flushSync(() => set({ open: false }))
  // After a sheet has finished giving focus back to whatever had it.
  requestAnimationFrame(() => state.focus !== null && itemEl(state.focus)?.focus({ preventScroll: true }))
}
