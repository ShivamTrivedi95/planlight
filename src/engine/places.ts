import { NOBODY, type Item, type Items } from './items.ts'
import { exactly, parseFilter } from './query.ts'

/*
  The places in the sidebar. Each one is only a filter with a name, so there is one way to narrow a plan down and
  not two, and the number beside a place is exactly how many items you'll see there.
*/

export type Place = { id: string; name: string; filter: string; count: number; done: number; late: number }
export type Places = { views: Place[]; teams: Place[]; people: Place[] }

const VIEWS: [id: string, name: string, filter: string][] = [
  ['all', 'All items', ''], ['late', 'Late', 'is:late'], ['week', 'Due within a week', 'due<7d -status:done'],
  ['unowned', 'No owner', 'is:unowned -status:done'], ['undated', 'No dates', 'is:undated'],
]

const known = new WeakMap<Items, Places>()
export function places(plan: { items: Items; owners: readonly string[]; streams: readonly string[] }): Places {
  const had = known.get(plan.items)
  if (had) return had
  const place = (id: string, name: string, filter: string): Place => ({ id, name, filter, count: 0, done: 0, late: 0 })
  const views = VIEWS.map((v) => ({ place: place(...v), test: parseFilter(v[2]).test }))
  const late = parseFilter('is:late').test
  const teams = new Map(plan.streams.map((n) => [n, place(`team ${n}`, n, exactly('team', n, plan.streams))]))
  const people = new Map(plan.owners.filter((n) => n !== NOBODY).map((n) => [n, place(`owner ${n}`, n, exactly('owner', n, plan.owners))]))
  const add = (p: Place | undefined, i: Item, isLate: boolean) => { if (p) { p.count++; if (i.status === 'done') p.done++; if (isLate) p.late++ } }
  for (const i of plan.items.values()) {
    const isLate = late(i)
    for (const v of views) if (v.test(i)) add(v.place, i, isLate)
    add(teams.get(i.stream), i, isLate)
    add(people.get(i.owner), i, isLate)
  }
  const value = { views: views.map((v) => v.place), teams: [...teams.values()], people: [...people.values()] }
  known.set(plan.items, value)
  return value
}

/** The place a filter stands for, if it's one of them. */
export const placeOf = (p: Places, filter: string) => [...p.views, ...p.teams, ...p.people].find((x) => x.filter === filter.trim().toLowerCase())
