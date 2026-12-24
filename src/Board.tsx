import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragMoveEvent } from '@dnd-kit/core'
import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Due, marks, Pick, StreamTag, Strip, TabContext, type Marks } from './bits.tsx'
import { compare, type Group } from './engine/arrange.ts'
import type { Item } from './engine/items.ts'
import { FoldButton } from './List.tsx'
import type { Snapshot } from './motion.ts'
import { useRows, type Line } from './rows.ts'
import { useScreen } from './screen.ts'
import { byHand, commit, foldKey, get, many, place, press, say, shown, sortedBy, tabStop, targets, undo, type State } from './store.ts'

/* Dragging is dnd-kit, drawing is TanStack Virtual: each column only holds the cards near the screen. */

const CardBody = ({ item, status }: { item: Item; status: boolean }) => (
  <>
    <span role="gridcell" className="ref">LA-{item.id}</span>
    <span role="gridcell" className="c-owner"><Pick field="owner" item={item} /></span>
    <span role="rowheader" className="title" data-title="">{item.title}</span>
    <span className="facts" role="presentation">
      {status && <span role="gridcell"><Pick field="status" item={item} named /></span>}
      <span role="gridcell"><Pick field="priority" item={item} named={!status} /></span>
      <span role="gridcell" className="c-stream"><StreamTag stream={item.stream} /></span>
      <span role="gridcell" className="c-date"><Due item={item} /></span>
    </span>
    <Strip item={item} />
  </>
)

const Card = memo(function Card({ item, top, index, lifted, status, ...m }: { item: Item; top: number; index: number; lifted: boolean; status: boolean } & Marks) {
  const { setNodeRef, listeners } = useDraggable({ id: item.id })
  return (
    <div ref={setNodeRef} role="row" aria-rowindex={index} aria-selected={m.selected} aria-current={m.focused || undefined} tabIndex={m.tab ? 0 : -1} className={'card' + marks(m) + (lifted ? ' lifted' : '')} data-item={item.id} data-shape="" style={{ top }}
      {...listeners} onKeyDown={undefined} onFocus={() => place(item.id)} onClick={(e) => press(e, item.id)}>
      <TabContext value={m.tab}><CardBody item={item} status={status} /></TabContext>
    </div>
  )
})

type Target = { key: string; index: number }

/** The column under the pointer, wherever in it you are. */
const column: CollisionDetection = ({ droppableContainers, droppableRects, pointerCoordinates }) => {
  const over = pointerCoordinates && droppableContainers.find((c) => { const r = droppableRects.get(c.id); return r && pointerCoordinates.x >= r.left - 6 && pointerCoordinates.x < r.right + 6 })
  return over ? [{ id: over.id }] : []
}
// Moves are announced by the message that follows them, in words. The keyboard has its own way: Alt with an arrow.
const quiet = { screenReaderInstructions: { draggable: '' }, announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined } }

export function Board({ s }: { s: State }) {
  const { groups, matches } = shown(s)
  const tab = tabStop(s)
  const { scale } = useScreen()
  const [drag, setDrag] = useState<{ ids: number[]; w: number; grip: { x: number; y: number } } | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 380, tolerance: 8 } }))
  const size = Math.round(124 * scale)
  const status = s.group !== 'status'

  const clear = () => { document.body.classList.remove('dragging'); setDrag(null); setTarget(null) }

  /** Which gap in the column the pointer is nearest, counted without the cards being moved. */
  const aim = (e: DragMoveEvent): Target | null => {
    if (!e.over || !drag) return null
    const key = String(e.over.id)
    const group = shown().groups.find((g) => g.key === key)!.items
    const rest = group.filter((i) => !drag.ids.includes(i.id))
    const now = get()
    if (now.sorts.length) {
      const order = compare(now.sorts)
      const mine = { ...now.items.get(drag.ids[0])!, [now.group]: key }
      return { key, index: rest.filter((i) => order(i, mine) < 0).length }
    }
    const pane = document.querySelector<HTMLElement>(`[data-col="${CSS.escape(key)}"] .cards`)
    const card = e.active.rect.current.translated
    if (!pane || !card) return { key, index: 0 }
    const y = card.top + drag.grip.y - pane.getBoundingClientRect().top + pane.scrollTop
    const passed = Math.max(0, Math.min(group.length, Math.round(y / size)))
    return { key, index: passed - group.slice(0, passed).filter((i) => drag.ids.includes(i.id)).length }
  }

  return (
    <DndContext sensors={sensors} collisionDetection={column} accessibility={quiet} autoScroll={{ threshold: { x: 0.08, y: 0.14 } }}
      onDragStart={({ active, activatorEvent: e }) => {
        document.body.classList.add('dragging')
        const id = Number(active.id)
        const r = document.querySelector(`.card[data-item="${id}"]`)!.getBoundingClientRect()
        const p = 'touches' in e ? (e as TouchEvent).touches[0] : (e as MouseEvent)
        if ('touches' in e) navigator.vibrate?.(8)
        setDrag({ ids: targets(id), w: r.width, grip: { x: p.clientX - r.left, y: p.clientY - r.top } })
      }}
      onDragMove={(e) => {
        const next = aim(e)
        if (next?.key !== target?.key || next?.index !== target?.index) setTarget(next)
      }}
      onDragCancel={clear}
      onDragEnd={(e) => {
        const drop = aim(e)
        const at = e.active.rect.current.translated
        const ids = drag?.ids ?? []
        flushSync(clear)
        if (!drop || !at) return
        const now = get()
        const rest = shown().groups.find((g) => g.key === drop.key)!.items.filter((i) => !ids.includes(i.id))
        const above = rest[drop.index - 1]?.order ?? (rest[0]?.order ?? 0) - 1
        const below = rest[drop.index]?.order ?? above + 1
        const patches = new Map(ids.map((i, n): [number, Partial<Item>] => [
          i, { [now.group]: drop.key, ...(!now.sorts.length && { order: above + ((below - above) * (n + 1)) / (ids.length + 1) }) },
        ]))
        const label = groups.find((g) => g.key === drop.key)!.label
        const changes = ids.filter((i) => now.items.get(i)![now.group] !== drop.key).length
        const from = new Map(ids.map((i, n) => [i, { x: at.left, y: at.top + n * 8 }])) as unknown as Snapshot
        const what = ids.length === 1 ? `“${now.items.get(ids[0])!.title}”` : many(ids.length)
        if (!commit(changes ? `${what} to ${label}` : `reorder ${what}`, patches, from)) return
        if (now.sorts.length) say(`Cards are sorted by ${sortedBy()}, so it landed in order`, byHand)
        else if (changes) say(`Moved ${what} to ${label}`, { label: 'Undo', run: undo })
      }}>
      <div className="board" data-sx="0" role="group" aria-label="Board">
        {groups.map((g) => <Column key={g.key} s={s} g={g} tab={tab} size={size} status={status} matches={matches} lifted={drag?.ids} index={target?.key === g.key ? target.index : null} />)}
      </div>
      <DragOverlay dropAnimation={null} zIndex={20}>
        {drag && (
          <div className="ghost" aria-hidden="true">
            <div className="card"><CardBody item={s.items.get(drag.ids[0])!} status={status} /></div>
            {drag.ids.length > 1 && <b>{drag.ids.length}</b>}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

function Column({ s, g, tab, size, status, matches, lifted, index }: { s: State; g: Group; tab: number | null; size: number; status: boolean; matches: (i: Item) => boolean; lifted?: number[]; index: number | null }) {
  const folded = s.collapsed.has(foldKey(s, g.key))
  const pane = useRef<HTMLDivElement>(null)
  const { setNodeRef } = useDroppable({ id: g.key })
  const hold = useCallback((el: HTMLDivElement | null) => { pane.current = el; setNodeRef(el) }, [setNodeRef])
  const lines = useMemo<Line[]>(() => (folded ? [] : g.items.map((i) => ({ key: `i${i.id}`, id: i.id, size }))), [g.items, folded, size])
  const mine = g.items.some((i) => i.id === tab) ? tab : null
  const rows = useRows(pane, lines, { head: 0, pin: mine })
  // Back to a place among every card, the lifted ones included.
  let line: number | null = null
  if (index !== null) { line = 0; for (let left = index; line < g.items.length && (left > 0 || lifted?.includes(g.items[line].id)); line++) if (!lifted?.includes(g.items[line].id)) left-- }
  return (
    <section ref={folded ? setNodeRef : undefined} aria-label={`${g.label}, ${g.items.length}`} className={`col ${status ? '' : g.key}` + (folded ? ' folded' : '') + (index !== null ? ' over' : '')} data-col={g.key}>
      <h2><FoldButton s={s} g={g} /></h2>
      {!folded && (
        <div className="cards" ref={hold} data-sy="0" role={g.items.length ? 'grid' : undefined} aria-label={g.items.length ? g.label : undefined} aria-multiselectable={g.items.length ? true : undefined} aria-rowcount={g.items.length || undefined}>
          <div className="rows" role="presentation" style={{ height: rows.height }}>
            {rows.drawn.map((v) => {
              const item = s.items.get(lines[v.index].id!)!
              return <Card key={item.id} item={item} top={rows.tops[v.index]} index={v.index + 1} lifted={!!lifted?.includes(item.id)} status={status} selected={s.selected.has(item.id)} focused={s.focus === item.id} tab={tab === item.id} dim={!matches(item)} />
            })}
            {line !== null && <i className="drop-line" style={{ top: line * size }} />}
          </div>
          {!g.items.length && <p className="none">Nothing here yet</p>}
        </div>
      )}
    </section>
  )
}
