/* What a plan is made of. Nothing in this folder knows about React or the screen. */

export const STATUSES = ['todo', 'doing', 'review', 'done'] as const
export type Status = (typeof STATUSES)[number]
export const STATUS_NAMES: Record<Status, string> = { todo: 'To do', doing: 'In progress', review: 'In review', done: 'Done' }

export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]
export const PRIORITY_NAMES: Record<Priority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' }

/** The owner of an item that has none. */
export const NOBODY = 'Nobody'

export type Item = {
  id: number
  title: string
  /** The team. */
  stream: string
  status: Status
  owner: string
  priority: Priority
  /** First working day, or null when nobody has planned it. */
  start: number | null
  /** Length in working days. */
  len: number
  milestone: boolean
  /** Items that have to finish before this one starts. */
  deps: number[]
  /** Place in the order set by hand. */
  order: number
}
export type Items = Map<number, Item>

export type Plan = {
  name: string
  items: Items
  /** Everyone and every team in the plan, in the order to show them. */
  owners: string[]
  streams: string[]
  /** The item the whole plan works towards, if it has one. */
  goal: number | null
}

/** Everyone who appears in some items, with "nobody" last. */
export function namesIn(items: Iterable<Item>, owners: readonly string[] = [], streams: readonly string[] = []) {
  const o = new Set(owners)
  const t = new Set(streams)
  for (const i of items) { o.add(i.owner); t.add(i.stream) }
  o.delete(NOBODY)
  return { owners: [...o, NOBODY], streams: [...t] }
}
