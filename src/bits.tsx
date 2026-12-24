import type { CSSProperties, ReactNode } from 'react'
import { OWNERS, PRIORITY_NAMES, STATUS_NAMES, type Item, type Owner } from './data.ts'
import { range, toDay } from './dates.ts'
import { PriorityIcon, StatusIcon } from './icons.tsx'
import { isLate } from './query.ts'
import { openMenu, targets, type Field } from './store.ts'

/* The same parts in a row, a card, a bar and the panel. */

export function Avatar({ owner }: { owner: Owner }) {
  return owner === 'Nobody'
    ? <i className="avatar none" aria-hidden="true" />
    : <i className="avatar" aria-hidden="true" style={{ '--h': OWNERS.indexOf(owner) * 51 + 10 } as CSSProperties} data-letters={owner.slice(0, 2)} />
}

const NAMES: Record<Field, (i: Item) => string> = {
  status: (i) => `Status: ${STATUS_NAMES[i.status]}`,
  priority: (i) => `Priority: ${PRIORITY_NAMES[i.priority]}`,
  owner: (i) => `Owner: ${i.owner}`,
}

/**
 * An icon you can change. They all open the same React Aria menu (see PickMenu), because 300 items with three menus
 * each would be 900 of them. Only the item you're on puts its buttons in the Tab order.
 */
export function Pick({ field, item, tab, children }: { field: Field; item: Item; tab: boolean; children?: ReactNode }) {
  return (
    <button type="button" className="pick" data-pick={field} tabIndex={tab ? 0 : -1} aria-haspopup="menu" aria-label={NAMES[field](item)}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); openMenu(field, targets(item.id), e.currentTarget) }}>
      {field === 'status' ? <StatusIcon status={item.status} /> : field === 'priority' ? <PriorityIcon priority={item.priority} /> : <Avatar owner={item.owner} />}
      {children}
    </button>
  )
}

export function Dates({ item }: { item: Item }) {
  if (item.start === null) return <span className="dates none">No dates</span>
  const late = isLate(item)
  return <span className={late ? 'dates late' : 'dates'}>{late && <b>Late</b>} {range(item.start, item.len)}</span>
}

/** Where the item sits in the whole plan. The same stretch of time becomes the bar in the Gantt. */
export function Strip({ item }: { item: Item }) {
  if (item.start === null) return <span className="strip none" aria-hidden="true" />
  const from = toDay(item.start)
  return (
    <span className={`strip ${item.status}` + (isLate(item) ? ' overdue' : '')} aria-hidden="true">
      <i style={{ '--from': from, '--days': toDay(item.start + item.len - 1) + 1 - from } as CSSProperties} />
    </span>
  )
}

export type Marks = {
  selected: boolean
  /** Your place: the item you're on. */
  focused: boolean
  /** The one item Tab lands on. */
  tab: boolean
  dim: boolean
  near: boolean
}
export const marks = (m: Marks) => (m.selected ? ' selected' : '') + (m.focused ? ' lit' : '') + (m.dim ? ' dim' : '')
