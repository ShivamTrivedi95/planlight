import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { arrangement, SORT_NAMES, totals, type GroupBy, type Shown, type Sort, type SortBy } from './engine/arrange.ts'
import { shortDate, toDay } from './engine/dates.ts'
import { demoPlan } from './engine/demo.ts'
import { namesIn, NOBODY, STATUS_NAMES, type Item, type Items, type Plan, type Status } from './engine/items.ts'
import { placeOf, places } from './engine/places.ts'
import { parseFilter } from './engine/query.ts'
import { followers, reschedule, type Span } from './engine/schedule.ts'
import { capture, flash, glide, itemEl, reveal, travel, type Snapshot } from './motion.ts'
import { arrival, placeNext } from './rows.ts'
import { screen } from './screen.ts'

export const VIEWS = ['list', 'board', 'gantt'] as const
export type View = (typeof VIEWS)[number]
/** Null means the item isn't there on that side: it was added, or deleted. */
type Rows = Map<number, Item | null>
type Change = { label: string; before: Rows; after: Rows }
export type Toast = { text: string; action?: { label: string; run: () => void } }
export type Field = 'status' | 'priority' | 'owner'

export const COLUMNS = { id: 'Ref', title: 'Name', status: 'Status', priority: 'Priority', owner: 'Owner', stream: 'Team', start: 'Start', date: 'Due', len: 'Days', timeline: 'Timeline' }
export type ColumnId = keyof typeof COLUMNS

export type State = {
  /** Counts up with every plan opened, so views know to start afresh. */
  plan: number
  name: string
  items: Items
  owners: readonly string[]
  streams: readonly string[]
  goal: number | null
  view: View
  filter: string
  group: GroupBy
  /** What comes first, then what settles ties. Empty means by hand. */
  sorts: readonly Sort[]
  selected: ReadonlySet<number>
  focus: number | null
  /** Whether the item is open, and what opened it. */
  open: false | 'press' | 'key'
  collapsed: ReadonlySet<string>
  /** Columns switched off in the list. */
  hidden: ReadonlySet<ColumnId>
  /** Columns in the order they're shown. */
  columns: readonly ColumnId[]
  /** Items an edit pushed out of the filter. They stay, dimmed, until the filter changes. */
  held: ReadonlySet<number>
  past: Change[]
  future: Change[]
  /** The one menu that sets a status, priority or owner, and the thing it opened from. */
  menu: { field: Field; ids: number[]; anchor: HTMLElement } | null
  /** Shortcuts like J, S and Z. Off for people whose speech software or switches trigger them by accident. */
  letters: boolean
  guide: boolean
  /** The item whose name is being typed in the list, and whether it was only just added. */
  editing: { id: number; fresh: boolean } | null
  /** The window that's open in the middle. */
  dialog: 'commands' | 'import' | 'versions' | null
  /** The sidebar beside the work, where there's room for it. */
  sidebar: boolean
  /** The sidebar over the work, where there isn't. */
  drawer: boolean
  foldedSections: ReadonlySet<string>
  /** Width of one day in the Gantt. */
  zoom: number
  critical: boolean
}

const START = { filter: '', selected: new Set<number>(), focus: null, open: false, collapsed: new Set<string>(), held: new Set<number>(), past: [], future: [], menu: null, editing: null, critical: false, drawer: false } satisfies Partial<State>
let state: State = {
  ...START, ...demoPlan(), plan: 1, view: 'list', group: 'status', sorts: [],
  hidden: new Set(['start', 'len']), columns: Object.keys(COLUMNS) as ColumnId[], letters: true, guide: false, dialog: null, zoom: 14, sidebar: true, foldedSections: new Set(),
}
/* Preferences outlast a refresh. The plan itself doesn't yet. */
const SAVED = 'steadline'
type Saved = { hidden?: ColumnId[]; columns?: ColumnId[]; letters?: boolean; sidebar?: boolean; foldedSections?: string[] }
try {
  const p = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Saved
  const real = (list?: ColumnId[]) => list?.filter((c) => c in COLUMNS)
  const columns = real(p.columns)
  if (p.hidden) state.hidden = new Set(real(p.hidden))
  if (columns) state.columns = [...new Set([...columns, ...state.columns])]
  if (typeof p.letters === 'boolean') state.letters = p.letters
  if (typeof p.sidebar === 'boolean') state.sidebar = p.sidebar
  if (Array.isArray(p.foldedSections)) state.foldedSections = new Set(p.foldedSections)
} catch { /* Private windows can refuse storage. Everything still works, it just isn't remembered. */ }
type Preferences = Partial<Pick<State, 'hidden' | 'columns' | 'letters' | 'sidebar' | 'foldedSections'>>
export function prefer(patch: Preferences | ((s: State) => Preferences)) {
  set(typeof patch === 'function' ? patch(state) : patch)
  const { hidden, columns, letters, sidebar, foldedSections } = state
  try { localStorage.setItem(SAVED, JSON.stringify({ hidden: [...hidden], columns, letters, sidebar, foldedSections: [...foldedSections] })) } catch { /* As above. */ }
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

let memo: { of: State; value: Shown } | null = null
export function shown(s: State = state): Shown {
  const m = memo?.of
  if (m && m.items === s.items && m.filter === s.filter && m.group === s.group && m.sorts === s.sorts && m.held === s.held && m.owners === s.owners && m.streams === s.streams) return memo!.value
  const value = arrangement(s)
  memo = { of: s, value }
  return value
}
export const foldKey = (s: State, key: string) => `${s.group}:${key}`
let line: { of: Shown; collapsed: State['collapsed']; items: Item[]; at: Map<number, number> } | null = null
function inLine(s: State) {
  const of = shown(s)
  if (line?.of !== of || line.collapsed !== s.collapsed) {
    const items = of.groups.flatMap((g) => (s.collapsed.has(foldKey(s, g.key)) ? [] : g.items))
    line = { of, collapsed: s.collapsed, items, at: new Map(items.map((i, n) => [i.id, n])) }
  }
  return line
}
/** Every item that isn't inside a folded group, top to bottom. */
export const inOrder = (s: State = state) => inLine(s).items
/** Where an item is in that order, or undefined if it's out of sight. */
export const indexOf = (id: number, s: State = state) => inLine(s).at.get(id)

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

function apply(rows: Rows) {
  const items = new Map(state.items)
  const { test } = parseFilter(state.filter)
  const held = new Set(state.held)
  const selected = new Set(state.selected)
  let gone = false
  for (const [id, i] of rows) {
    const was = state.items.get(id)
    if (i) {
      items.set(id, i)
      if (!test(i) && (!was || test(was))) held.add(id)
    } else {
      gone = true
      items.delete(id)
      held.delete(id)
      selected.delete(id)
    }
  }
  const patch: Partial<State> = { items, held }
  if (gone) {
    patch.selected = selected
    patch.editing = null
    // Your place moves to the next item that's still there.
    if (state.focus !== null && !items.has(state.focus)) {
      const at = indexOf(state.focus) ?? 0
      const order = inOrder()
      patch.focus = (order.slice(at).find((i) => items.has(i.id)) ?? order.slice(0, at).findLast((i) => items.has(i.id)))?.id ?? null
      patch.open = false
    }
  }
  const names = namesIn([...rows.values()].filter((i) => i !== null), state.owners, state.streams)
  if (names.owners.length > state.owners.length) patch.owners = names.owners
  if (names.streams.length > state.streams.length) patch.streams = names.streams
  set(patch)
}

/** Makes a change that can be undone. `and` is what else should be true once it's made. */
function record(label: string, before: Rows, after: Rows, from?: Snapshot, and?: Partial<State>) {
  const places = capture()
  for (const [id, l] of from ?? []) places.set(id, l)
  keepFocus(() => {
    flushSync(() => {
      set({ past: [...state.past, { label, before, after }], future: [] })
      apply(after)
      if (and) set(and)
    })
  })
  glide(places)
}

/** `from` lets a drop start from where the pointer let go instead of the old place. */
export function commit(label: string, patches: Map<number, Partial<Item>>, from?: Snapshot) {
  const before: Rows = new Map()
  const after: Rows = new Map()
  for (const [id, patch] of patches) {
    const old = state.items.get(id)!
    if (!Object.entries(patch).some(([k, v]) => old[k as keyof Item] !== v)) continue
    before.set(id, old)
    after.set(id, { ...old, ...patch })
  }
  if (!after.size) return false
  record(label, before, after, from)
  return true
}

let topId = 0
let topOf = 0
/** A number no item has had, not even a deleted one, because undo may bring it back. */
function nextId() {
  if (topOf !== state.plan) { topOf = state.plan; topId = 0; for (const id of state.items.keys()) topId = Math.max(topId, id) }
  return topId + 1
}

/** Adds items that were read from somewhere else. */
export function addItems(items: Item[], label: string) {
  if (!items.length) return
  topId = Math.max(nextId() - 1, ...items.slice(-1).map((i) => i.id))
  record(label, new Map(items.map((i) => [i.id, null])), new Map(items.map((i) => [i.id, i])), undefined, { focus: items[0].id })
  goTo(items[0].id)
  say(`Added ${many(items.length)}`, undoable)
}
/** Where new items start counting from. */
export const nextFree = () => { const id = nextId(); let place = -1; for (const i of state.items.values()) place = Math.max(place, i.order); return { id, place: Math.floor(place) + 1 } }

/** A new item under the one you're on, in the same group, ready to be named. */
export function addItem() {
  const at = state.focus === null ? undefined : state.items.get(state.focus)
  const id = nextId()
  const group = shown().groups.find((g) => at && g.key === at[state.group]) ?? shown().groups[0]
  const below = at && group.items[group.items.indexOf(at) + 1]
  const order = !at ? (group.items[0]?.order ?? 0) - 1 : below && below.order > at.order ? (at.order + below.order) / 2 : at.order + 0.5
  const item: Item = { id, title: 'New item', stream: at?.stream ?? state.streams[0] ?? 'No team', status: 'todo', owner: NOBODY, priority: 'medium', start: null, len: 1, milestone: false, deps: [], order }
  if (group) Object.assign(item, { [state.group]: group.key })
  // In a team's or a person's place, a new item is theirs.
  const here = placeOf(places(state), state.filter)
  if (here?.id.startsWith('team ')) item.stream = here.name
  if (here?.id.startsWith('owner ')) item.owner = here.name
  topId = id
  const inList = state.view === 'list' && innerWidth >= 600
  const k = foldKey(state, item[state.group])
  record('new item', new Map([[id, null]]), new Map([[id, item]]), undefined, {
    focus: id, selected: new Set(), collapsed: new Set([...state.collapsed].filter((c) => c !== k)), ...(inList ? { editing: { id, fresh: true } } : { open: 'key' as const }),
  })
  reveal(id)
}

/** Deletes items, and the links to them, as one change. */
export function removeItems(ids: number[]) {
  const gone = new Set(ids)
  const before: Rows = new Map()
  const after: Rows = new Map()
  const next = followers(state.items)
  for (const id of ids) {
    before.set(id, state.items.get(id)!)
    after.set(id, null)
    for (const f of next.get(id) ?? []) {
      if (gone.has(f) || after.has(f)) continue
      const i = state.items.get(f)!
      before.set(f, i)
      after.set(f, { ...i, deps: i.deps.filter((d) => !gone.has(d)) })
    }
  }
  const what = ids.length === 1 ? `“${state.items.get(ids[0])!.title}”` : many(ids.length)
  record(`delete ${what}`, before, after)
  if (state.focus !== null) { reveal(state.focus); itemEl(state.focus)?.focus({ preventScroll: true }) }
  say(`Deleted ${what}`, undoable)
}

/* Naming an item where it stands. */

export const startEdit = (id: number) => { focusItem(id); set({ editing: { id, fresh: false } }) }
/** Null means Escape. A new item nobody named goes away again. */
export function endEdit(title: string | null) {
  const e = state.editing
  if (!e) return
  const name = title?.trim()
  flushSync(() => set({ editing: null }))
  if (e.fresh && !name) {
    const last = state.past.at(-1)!
    flushSync(() => { apply(last.before); set({ past: state.past.slice(0, -1) }) })
  } else if (name && e.fresh) {
    // Adding and naming it are one step to undo.
    const last = state.past.at(-1)!
    const item = { ...state.items.get(e.id)!, title: name }
    flushSync(() => { apply(new Map([[e.id, item]])); set({ past: [...state.past.slice(0, -1), { ...last, label: `new item “${name}”`, after: new Map([[e.id, item]]) }] }) })
  } else if (name) setField([e.id], 'title', name)
  if (state.focus !== null) itemEl(state.focus)?.focus({ preventScroll: true })
}

/* Other plans. */

let plans = 1
export function openPlan(plan: Plan) {
  const was = state
  const open = (p: Partial<State>) => flushSync(() => set({ ...START, ...p, plan: ++plans, dialog: null }))
  open({ ...plan, sorts: [] })
  say(`Opened ${plan.name}, ${many(plan.items.size)}`, { label: 'Go back', run: () => open({ name: was.name, items: was.items, owners: was.owners, streams: was.streams, goal: was.goal, past: was.past, future: was.future, sorts: was.sorts }) })
}

function step(back: boolean) {
  const from = back ? state.past : state.future
  const change = from.at(-1)
  if (!change) return say(back ? 'Nothing to undo' : 'Nothing to redo')
  const rows = back ? change.before : change.after
  const places = capture()
  const there = [...rows].filter(([, i]) => i).map(([id]) => id)
  const first = rows.get(state.focus!) ? state.focus! : (there[0] ?? null)
  keepFocus(() => flushSync(() => {
    apply(rows)
    set({
      ...(first !== null && { focus: first }),
      past: back ? state.past.slice(0, -1) : [...state.past, change],
      future: back ? [...state.future, change] : state.future.slice(0, -1),
    })
  }))
  say(`${back ? 'Undid' : 'Redid'}: ${change.label}`, { label: back ? 'Redo' : 'Undo', run: back ? redo : undo })
  glide(places)
  if (first !== null) reveal(first)
  flash(there)
}
export const undo = () => step(true)
export const redo = () => step(false)
const undoable = { label: 'Undo', run: undo }

/** The item the plan works towards. A plan from a file has none, and then the last thing to finish stands in. */
export const launch = (s = state): Item | undefined => s.items.get(s.goal ?? totals(s.items).lastId ?? -1)

export const many = (n: number) => (n === 1 ? '1 item' : `${n.toLocaleString('en-GB')} items`)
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
  say([`Moved ${what}`, pushed && `pushed ${many(pushed)}`, was && now && now.start !== was.start && `${state.goal === null ? 'the plan now ends' : 'launch is now'} ${shortDate(toDay(now.start! + (state.goal === null ? now.len - 1 : 0)))}`].filter(Boolean).join(', '), undoable)
  return true
}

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
  const y = anchor === null ? 0 : places.get(anchor)!.y
  Object.assign(arrival, { id: anchor, y })
  keepFocus(() => {
    flushSync(() => set({ view, held: keep.size === state.held.size ? state.held : keep }))
    if (anchor !== null) reveal(anchor, y)
  })
  travel(places, stage(), new Set([...(state.focus === null ? [] : [state.focus]), ...state.selected]))
}

export function toggleSidebar() {
  if (!screen().wide) return set({ drawer: !state.drawer })
  // Focus inside a sidebar that's leaving goes to the button that brings it back.
  if (document.activeElement?.closest('.sidebar')) document.querySelector<HTMLElement>('.who .icon-button')?.focus()
  prefer({ sidebar: !state.sidebar })
}

export function setFilter(filter: string) {
  set({ filter, held: new Set() })
}
export function arrange(patch: Partial<Pick<State, 'group' | 'sorts' | 'collapsed'>>) {
  const places = capture()
  const anchor = anchorIn(places)
  if (anchor !== null) placeNext(anchor, places.get(anchor)!.y)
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
  flushSync(() => set({ focus: id, open }))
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
  flushSync(() => set({ ...patch, focus: id, ...(open && { open: 'press' as const }) }))
  reveal(id)
  flash([id])
}

let rangeFrom: number | null = null
export function toggleSelect(id: number, range = false) {
  const selected = new Set(state.selected)
  if (range && (rangeFrom ?? state.focus) !== null) {
    const [a, b] = [indexOf(rangeFrom ?? state.focus!) ?? 0, indexOf(id) ?? 0].sort((x, y) => x - y)
    for (const i of inOrder().slice(a, b + 1)) selected.add(i.id)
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

export const sortBy = (by: SortBy) => arrange({ sorts: by === 'manual' ? [] : [{ by, desc: false }] })
export const sortedBy = () => SORT_NAMES[state.sorts[0].by].toLowerCase()
export const byHand = { label: 'Sort by hand', run: () => sortBy('manual') }

/** Moves an item up or down inside its group. */
export function reorder(id: number, by: number) {
  if (state.sorts.length) return say(`Items are sorted by ${sortedBy()}`, byHand)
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
export const place = (id: number) => { if (state.focus !== id) set({ focus: id }) }

/** The one item in the Tab order: your place if it's on this screen, otherwise the first item. */
export function tabStop(s: State): number | null {
  return s.focus !== null && indexOf(s.focus, s) !== undefined ? s.focus : (inOrder(s)[0]?.id ?? null)
}

export function closeItem() {
  flushSync(() => set({ open: false }))
  // After a sheet has finished giving focus back to whatever had it.
  requestAnimationFrame(() => state.focus !== null && itemEl(state.focus)?.focus({ preventScroll: true }))
}
