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

/** Working days each item can slip before the last date moves. Zero means it decides the end date. */
export function slack(items: Map<number, Planned>): Map<number, number> {
  const next = followers(items)
  let end = -Infinity
  for (const i of items.values()) if (i.start !== null) end = Math.max(end, i.start + i.len)
  const latest = new Map<number, number>()
  const latestEnd = (id: number): number => {
    const known = latest.get(id)
    if (known !== undefined) return known
    let e = end
    for (const n of next.get(id) ?? []) {
      const item = items.get(n)!
      if (item.start !== null) e = Math.min(e, latestEnd(n) - item.len)
    }
    latest.set(id, e)
    return e
  }
  const out = new Map<number, number>()
  for (const i of items.values()) if (i.start !== null) out.set(i.id, latestEnd(i.id) - i.start - i.len)
  return out
}
