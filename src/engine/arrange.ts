import { NOBODY, PRIORITIES, STATUSES, STATUS_NAMES, type Item, type Items, type Status } from './items.ts'
import { isLate, parseFilter, type Test } from './query.ts'

/* Filter, group and sort: one answer to "what is shown, in what order", used by every view. */

export type GroupBy = 'status' | 'stream' | 'owner'
export type SortBy = 'manual' | 'date' | 'start' | 'priority' | 'status' | 'owner' | 'stream' | 'title' | 'id' | 'len'
export type Sort = { by: SortBy; desc: boolean }
export const SORT_NAMES: Record<SortBy, string> = { manual: 'By hand', date: 'Due date', start: 'Start date', priority: 'Priority', status: 'Status', owner: 'Owner', stream: 'Team', title: 'Name', id: 'Reference', len: 'Duration' }

const KEYS: Record<SortBy, (i: Item) => number | string | null> = {
  manual: (i) => i.order,
  date: (i) => (i.start === null ? null : i.start + i.len),
  start: (i) => i.start,
  priority: (i) => PRIORITIES.indexOf(i.priority),
  status: (i) => STATUSES.indexOf(i.status),
  owner: (i) => (i.owner === NOBODY ? null : i.owner),
  stream: (i) => i.stream,
  title: (i) => i.title,
  id: (i) => i.id,
  len: (i) => (i.start === null ? null : i.len),
}
/*
  Names sort without caring about capitals or accents, and "lamp 9" comes before "lamp 10". Asking the browser to
  compare 50,000 names that way takes over 100 ms, so each name is turned into a plain key once and kept.
*/
const plain = new Map<string, string>()
function key(text: string) {
  let k = plain.get(text)
  if (k === undefined) {
    if (plain.size > 200_000) plain.clear()
    k = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\d+/g, (n) => n.padStart(8, '0'))
    plain.set(text, k)
  }
  return k
}

/** Items without a value come last in either direction. Ties go to the next sort, then to the order set by hand. */
export const compare = (sorts: readonly Sort[]) => {
  const by = sorts.filter((s) => s.by !== 'manual').map((s) => ({ of: KEYS[s.by], way: s.desc ? -1 : 1 }))
  return (a: Item, b: Item) => {
    for (const { of, way } of by) {
      const x = of(a)
      const y = of(b)
      if (x === y) continue
      if (x === null || y === null) return x === null ? 1 : -1
      if (typeof x === 'number') return (x - (y as number)) * way
      const [p, q] = [key(x), key(y as string)]
      if (p !== q) return p < q ? -way : way
    }
    return a.order - b.order
  }
}

/** Puts a whole list in order. Each item's values are looked up once, not at every comparison, which matters at 50,000. */
export function sorted(items: Item[], sorts: readonly Sort[]): Item[] {
  const by = sorts.filter((s) => s.by !== 'manual')
  if (!by.length) return items.sort((a, b) => a.order - b.order)
  const of = KEYS[by[0].by]
  const way = by[0].desc ? -1 : 1
  const rest = compare(by.slice(1))
  const list = items.map((item) => { const v = of(item); return { item, v: typeof v === 'string' ? key(v) : v } })
  list.sort((a, b) => {
    if (a.v === b.v) return rest(a.item, b.item)
    if (a.v === null || b.v === null) return a.v === null ? 1 : -1
    return a.v < b.v ? -way : way
  })
  return list.map((l) => l.item)
}

export type Group = { key: string; label: string; items: Item[] }
export type Shown = { groups: Group[]; count: number; matches: Test; unknown: string[]; problems: string[] }
export type Arrangement = { items: Items; owners: readonly string[]; streams: readonly string[]; filter: string; group: GroupBy; sorts: readonly Sort[]; held: ReadonlySet<number> }

/** `held` items are shown even though the filter says no: an edit just pushed them out. */
export function arrangement(a: Arrangement): Shown {
  const { test, unknown, problems } = parseFilter(a.filter)
  const keys = a.group === 'status' ? STATUSES : a.group === 'owner' ? a.owners : a.streams
  const buckets = new Map<string, Item[]>(keys.map((k) => [k, []]))
  let count = 0
  for (const i of a.items.values())
    if (test(i) || a.held.has(i.id)) {
      buckets.get(i[a.group])!.push(i)
      count++
    }
  const groups = [...buckets].map(([key, items]) => ({ key, items: sorted(items, a.sorts), label: a.group === 'status' ? STATUS_NAMES[key as Status] : key === NOBODY ? 'No owner' : key }))
  return { groups, count, matches: test, unknown, problems }
}

export type Totals = { late: number; days: number; done: number; first: number | null; last: number | null; lastId: number | null; status: Record<Status, number> }
const known = new WeakMap<object, Totals>()
/** What some items add up to. Counted once for each list, because headings ask on every scroll. */
export function totals(items: Items | readonly Item[]): Totals {
  const had = known.get(items)
  if (had) return had
  const t: Totals = { late: 0, days: 0, done: 0, first: null, last: null, lastId: null, status: { todo: 0, doing: 0, review: 0, done: 0 } }
  for (const i of items.values()) {
    t.status[i.status]++
    if (isLate(i)) t.late++
    if (i.start === null) continue
    t.days += i.len
    if (t.first === null || i.start < t.first) t.first = i.start
    const end = i.start + i.len - 1
    if (t.last === null || end > t.last) { t.last = end; t.lastId = i.id }
  }
  t.done = t.status.done
  known.set(items, t)
  return t
}
