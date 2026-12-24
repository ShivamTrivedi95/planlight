export type Span = { start: number; len: number }
type Planned = { id: number; start: number | null; len: number; deps: number[]; status: string }

export function followers(items: Map<number, Planned>): Map<number, number[]> {
  const out = new Map<number, number[]>()
  for (const item of items.values())
    for (const d of item.deps) {
      const list = out.get(d)
      if (list) list.push(item.id)
      else out.set(d, [item.id])
    }
  return out
}

/**
 * Moves some items and pushes whatever depends on them, only as far as needed.
 * Nothing is ever pulled earlier, finished work stays put, and items you moved yourself stay where you put them.
 */
export function reschedule(items: Map<number, Planned>, seeds: Map<number, Span>): Map<number, Span> {
  const next = followers(items)
  const moved = new Map(seeds)
  const queue = [...seeds.keys()]
  for (let i = 0; i < queue.length; i++) {
    const at = moved.get(queue[i])!
    const free = at.start + at.len
    for (const id of next.get(queue[i]) ?? []) {
      const item = items.get(id)!
      if (item.start === null || item.status === 'done' || seeds.has(id)) continue
      const now = moved.get(id)?.start ?? item.start
      if (now >= free) continue
      moved.set(id, { start: free, len: item.len })
      queue.push(id)
    }
  }
  for (const [id, s] of moved) {
    const item = items.get(id)!
    if (item.start === s.start && item.len === s.len) moved.delete(id)
  }
  return moved
}

/** The ids in an order where everything comes after what it waits for. Items in a loop are left out. */
export function sequence(items: ReadonlyMap<number, { deps: number[] }>, next: Map<number, number[]>): number[] {
  const left = new Map<number, number>()
  const out: number[] = []
  for (const [id, i] of items) if (i.deps.length) left.set(id, i.deps.length); else out.push(id)
  for (let n = 0; n < out.length; n++)
    for (const f of next.get(out[n]) ?? []) {
      const l = left.get(f)! - 1
      left.set(f, l)
      if (!l) out.push(f)
    }
  return out
}

/** Working days each item can slip before the last date moves. Zero means it decides the end date. */
export function slack(items: Map<number, Planned>): Map<number, number> {
  const next = followers(items)
  let end = -Infinity
  for (const i of items.values()) if (i.start !== null) end = Math.max(end, i.start + i.len)
  // From the end of the plan backwards, so a chain of any length is fine.
  const latest = new Map<number, number>()
  const order = sequence(items, next)
  for (let n = order.length - 1; n >= 0; n--) {
    let e = end
    for (const f of next.get(order[n]) ?? []) {
      const item = items.get(f)!
      if (item.start !== null) e = Math.min(e, (latest.get(f) ?? end) - item.len)
    }
    latest.set(order[n], e)
  }
  const out = new Map<number, number>()
  for (const i of items.values()) if (i.start !== null) out.set(i.id, (latest.get(i.id) ?? end) - i.start - i.len)
  return out
}
