import { memo } from 'react'
import { Checkbox } from 'react-aria-components'
import { Dates, marks, Pick, Strip, type Marks } from './bits.tsx'
import { shortDate, toDay } from './dates.ts'
import type { Item } from './data.ts'
import { onHold, wasDrag } from './drag.ts'
import { Check, Down, Waits } from './icons.tsx'
import { isLate } from './query.ts'
import { useScreen } from './screen.ts'
import { foldKey, place, press, shown, tabStop, toggleFold, toggleSelect, type Group, type State } from './store.ts'

/** An item too far away to draw: the right height, and still there for screen readers and the keyboard. */
export const Shell = ({ item, className, tab, shape }: { item: Item; className: string; tab: boolean; shape?: boolean }) => (
  <div role="row" aria-selected="false" tabIndex={tab ? 0 : -1} className={className} data-item={item.id} data-shape={shape ? '' : undefined}><span role="rowheader" className="sr">{item.title}</span></div>
)

const Row = memo(function Row({ item, ...m }: { item: Item } & Marks) {
  if (!m.near) return <Shell item={item} className="row" tab={m.tab} shape />
  return (
    <div role="row" aria-selected={m.selected} tabIndex={m.tab ? 0 : -1} className={'row' + marks(m)} data-item={item.id} data-shape=""
      onFocus={() => place(item.id)} onPointerDown={(e) => onHold(e, () => toggleSelect(item.id))} onContextMenu={(e) => wasDrag() && e.preventDefault()} onClick={(e) => !wasDrag() && press(e, item.id)}>
      <span role="gridcell" className="check" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <Checkbox aria-label={`Select ${item.title}`} excludeFromTabOrder={!m.tab} isSelected={m.selected} onChange={() => toggleSelect(item.id)}><i><Check weight="bold" aria-hidden /></i></Checkbox>
      </span>
      <span role="gridcell" className="c-status"><Pick field="status" item={item} tab={m.tab} /></span>
      <span role="rowheader" className="title" data-title="">{item.title}</span>
      <span role="gridcell" className="waits">{item.deps.length > 0 && <><Waits weight="bold" aria-hidden /><span className="sr">Waits for </span>{item.deps.length}</>}</span>
      <span role="gridcell" className="stream">{item.stream}</span>
      <span role="gridcell" className="when"><Strip item={item} /><Dates item={item} /></span>
      <span role="gridcell" className="c-priority"><Pick field="priority" item={item} tab={m.tab} /></span>
      <span role="gridcell" className="c-owner"><Pick field="owner" item={item} tab={m.tab} /></span>
    </div>
  )
})

export function List({ s }: { s: State }) {
  const { groups, matches } = shown(s)
  const tab = tabStop(s)
  const { scale } = useScreen()
  return (
    <div className="list" data-sy={48 * scale} role="grid" aria-label="Items" aria-multiselectable="true">
      {groups.map((g) => g.items.length > 0 && (
        <div key={g.key} role="rowgroup" aria-label={g.label}>
          <GroupHead s={s} g={g} />
          {!s.collapsed.has(foldKey(s, g.key)) &&
            g.items.map((i) => <Row key={i.id} item={i} selected={s.selected.has(i.id)} focused={s.focus === i.id} tab={tab === i.id} dim={!matches(i)} near={s.near.has(i.id)} />)}
        </div>
      ))}
    </div>
  )
}

export function FoldButton({ s, g }: { s: State; g: Group }) {
  return <button type="button" aria-expanded={!s.collapsed.has(foldKey(s, g.key))} onClick={() => toggleFold(g.key)}><Down weight="bold" aria-hidden />{g.label} <span className="count">{g.items.length}</span></button>
}

/** What a group adds up to: how many are late, and when the last of it ends. */
export function GroupHead({ s, g }: { s: State; g: Group }) {
  const late = g.items.filter(isLate).length
  const end = Math.max(...g.items.map((i) => (i.start === null ? -Infinity : i.start + i.len - 1)))
  return (
    <div role="row" className="group">
      <div role="gridcell" className="name"><h2><FoldButton s={s} g={g} /></h2></div>
      <p role="gridcell">{late > 0 && <b>{late} late</b>}{Number.isFinite(end) && <span>{g.key === 'done' ? 'Last finished' : 'Ends'} {shortDate(toDay(end))}</span>}</p>
    </div>
  )
}
