import { createContext, useContext, type CSSProperties } from 'react'
import { range, shortDate, toDay, TODAY_WORK } from './engine/dates.ts'
import { NOBODY, PRIORITY_NAMES, STATUS_NAMES, type Item } from './engine/items.ts'
import { Late, PriorityIcon, StatusIcon } from './icons.tsx'
import { isLate } from './engine/query.ts'
import { openMenu, targets, type Field } from './store.ts'

/* The same parts in a row, a card, a bar and the panel, so a status looks like a status wherever you meet it. */

/** The same person always gets the same colour, whoever else is in the plan. */
const hue = (name: string) => { let h = 7; for (const c of name) h = (h * 31 + c.codePointAt(0)!) % 3600; return (h * 137.5) % 360 }
/** Ann Lee is AL, Maya is Ma. */
const initials = (name: string) => { const w = name.trim().split(/\s+/); return w.length > 1 ? ([...w[0]][0] + [...w.at(-1)!][0]).toUpperCase() : [...name].slice(0, 2).join('') }

export function Avatar({ owner }: { owner: string }) {
  return owner === NOBODY
    ? <i className="avatar none" aria-hidden="true" />
    : <i className="avatar" aria-hidden="true" style={{ '--h': hue(owner) } as CSSProperties} data-letters={initials(owner)} />
}

/** Whether the item around these buttons is the one Tab lands on. */
export const TabContext = createContext(false)

const VALUE: Record<Field, (i: Item) => string> = {
  status: (i) => STATUS_NAMES[i.status],
  priority: (i) => PRIORITY_NAMES[i.priority],
  owner: (i) => (i.owner === NOBODY ? 'No owner' : i.owner),
}
const LABEL: Record<Field, string> = { status: 'Status', priority: 'Priority', owner: 'Owner' }

/**
 * A value you can change where you see it. They all open the same React Aria menu (see PickMenu).
 * Only the item you're on puts its buttons in the Tab order.
 */
export function Pick({ field, item, named }: { field: Field; item: Item; named?: boolean }) {
  const tab = useContext(TabContext)
  const value = VALUE[field](item)
  return (
    <button type="button" className={`pick ${field}-pick ${field === 'owner' ? (item.owner === NOBODY ? 'nobody' : '') : item[field]}`} data-pick={field} tabIndex={tab ? 0 : -1} aria-haspopup="menu" aria-label={`${LABEL[field]}: ${value}`}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); openMenu(field, targets(item.id), e.currentTarget) }}>
      {field === 'status' ? <StatusIcon status={item.status} /> : field === 'priority' ? <PriorityIcon priority={item.priority} /> : <Avatar owner={item.owner} />}
      {named && <span className="value">{value}</span>}
    </button>
  )
}

export const StreamTag = ({ stream }: { stream: string }) => <span className="stream">{stream}</span>

/** When it's due. If that has passed, how long ago, because that's what you'd ask next. */
export function Due({ item }: { item: Item }) {
  if (item.start === null) return <span className="due none">No dates</span>
  const end = item.start + item.len - 1
  if (!isLate(item)) return <span className="due">{shortDate(toDay(end))}</span>
  const days = TODAY_WORK - end
  return <span className="due late"><Late weight="fill" aria-hidden />{shortDate(toDay(end))} <small>{days} {days === 1 ? 'day' : 'days'} late</small></span>
}

/** Where the item sits in the whole plan. The same stretch of time becomes the bar in the Gantt. */
export function Strip({ item }: { item: Item }) {
  if (item.start === null) return <span className="strip none" aria-hidden="true" />
  const from = toDay(item.start)
  return (
    <span className={`strip ${item.status}` + (isLate(item) ? ' overdue' : '')} title={range(item.start, item.len)} aria-hidden="true">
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
}
export const marks = (m: Marks) => (m.selected ? ' selected' : '') + (m.focused ? ' current' : '') + (m.dim ? ' dim' : '')
