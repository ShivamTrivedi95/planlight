import { DndContext, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection } from '@dnd-kit/core'
import {
  columnOrderingFeature, columnResizingFeature, columnSizingFeature, columnVisibilityFeature, createColumnHelper, rowSortingFeature, tableFeatures, useTable,
  type ColumnSizingState, type Row as TableRow, type SortingState, type Updater,
} from '@tanstack/react-table'
import { createContext, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Checkbox, Input, TextField } from 'react-aria-components'
import { Due, marks, Pick, StreamTag, Strip, TabContext, type Marks } from './bits.tsx'
import { totals, type Group, type SortBy } from './engine/arrange.ts'
import { shortDate, toDay } from './engine/dates.ts'
import type { Item, Status } from './engine/items.ts'
import { onHold, wasDrag } from './drag.ts'
import { Check, Down, SortDown, SortUp, StatusIcon, Waits } from './icons.tsx'
import { useRows, type Line } from './rows.ts'
import { useScreen, type Layout } from './screen.ts'
import { arrange, COLUMNS, endEdit, foldKey, get, inOrder, place, prefer, press, set, shown, startEdit, tabStop, toggleFold, toggleSelect, type ColumnId, type State } from './store.ts'

/*
  The list is a TanStack Table: it owns the columns, their widths, which are hidden, and what a click on a heading does.
  Filtering, grouping and the order itself stay in the store, because the board and the Gantt need the same answer.
*/

const features = tableFeatures({ columnOrderingFeature, columnSizingFeature, columnResizingFeature, columnVisibilityFeature, rowSortingFeature })
const col = createColumnHelper<typeof features, Item>()
const columns = col.columns([
  col.accessor('id', { id: 'id', header: 'Ref', size: 76, minSize: 60, cell: (c) => <span className="ref">LA-{c.row.original.id}</span> }),
  col.accessor('title', { id: 'title', header: 'Name', size: 180, minSize: 140, cell: (c) => <Name item={c.row.original} /> }),
  col.accessor('status', { id: 'status', header: 'Status', size: 132, minSize: 60, cell: (c) => <Pick field="status" item={c.row.original} named /> }),
  col.accessor('priority', { id: 'priority', header: 'Priority', size: 108, minSize: 60, cell: (c) => <Pick field="priority" item={c.row.original} named /> }),
  col.accessor('owner', { id: 'owner', header: 'Owner', size: 124, minSize: 60, cell: (c) => <Pick field="owner" item={c.row.original} named /> }),
  col.accessor('stream', { id: 'stream', header: 'Team', size: 112, minSize: 70, cell: (c) => <StreamTag stream={c.row.original.stream} /> }),
  col.accessor('start', { id: 'start', header: 'Start', size: 78, minSize: 64, cell: (c) => { const { start } = c.row.original; return <span className="num">{start === null ? '–' : shortDate(toDay(start))}</span> } }),
  col.accessor((i) => i.start, { id: 'date', header: 'Due', size: 156, minSize: 80, cell: (c) => <Due item={c.row.original} /> }),
  col.accessor('len', { id: 'len', header: 'Days', size: 64, minSize: 52, cell: (c) => <span className="num">{c.row.original.start === null ? '–' : c.row.original.len}</span> }),
  col.accessor('order', { id: 'timeline', header: 'Timeline', size: 180, minSize: 90, enableSorting: false, cell: (c) => <Strip item={c.row.original} /> }),
])

/** Columns a smaller screen has no room for. On a phone what's left is laid out in two lines. */
const NO_ROOM: Record<Layout, ColumnId[]> = { desktop: [], tablet: ['id', 'stream', 'start', 'len', 'timeline'], phone: ['id', 'stream', 'start', 'len', 'priority'] }

const Editing = createContext<'fresh' | 'rename' | null>(null)
const Name = ({ item }: { item: Item }) => {
  const editing = useContext(Editing)
  return editing ? <Naming item={item} fresh={editing === 'fresh'} /> : <>
    <span className="title" data-title="" onDoubleClick={() => innerWidth >= 600 && startEdit(item.id)}>{item.title}</span>
    {item.deps.length > 0 && <span className="waits"><Waits weight="bold" aria-hidden /><span className="sr">Waits for </span>{item.deps.length}</span>}
  </>
}

/** The name, being typed. Enter or leaving keeps it, Escape doesn't. */
function Naming({ item, fresh }: { item: Item; fresh: boolean }) {
  const [text, setText] = useState(fresh ? '' : item.title)
  const over = useRef(false)
  const end = (t: string | null) => { if (!over.current) { over.current = true; endEdit(t) } }
  return (
    <TextField className="naming" aria-label="Name" value={text} onChange={setText} autoFocus>
      <Input placeholder="Name the new item" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onFocus={(e) => e.currentTarget.select()} onBlur={() => end(text)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) end(text); else if (e.key === 'Escape') end(null) }} />
    </TextField>
  )
}

type RowProps = { row: TableRow<typeof features, Item>; item: Item; cols: string; editing: 'fresh' | 'rename' | null; top: number; index: number; render: (row: TableRow<typeof features, Item>) => ReactNode } & Marks
const Row = memo(function Row({ row, item, top, index, render, editing, cols: _, ...m }: RowProps) {
  return (
    <div role="row" aria-rowindex={index} aria-selected={m.selected} aria-current={m.focused || undefined} tabIndex={m.tab ? 0 : -1} className={'row' + marks(m)} data-item={item.id} data-shape="" style={{ top }}
      onFocus={() => place(item.id)} onPointerDown={(e) => onHold(e, () => toggleSelect(item.id))} onContextMenu={(e) => wasDrag() && e.preventDefault()} onClick={(e) => !wasDrag() && press(e, item.id)}>
      <span role="gridcell" className="check" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        {/* The browser's own checkbox: there is one on every row, and it's a tenth of the work to draw. */}
        <label><input type="checkbox" aria-label={`Select ${item.title}`} tabIndex={m.tab ? 0 : -1} checked={m.selected} onChange={() => toggleSelect(item.id)} /><i><Check weight="bold" aria-hidden /></i></label>
      </span>
      <Editing value={editing}><TabContext value={m.tab}>{render(row)}</TabContext></Editing>
    </div>
  )
}, (a, b) => a.item === b.item && a.editing === b.editing && a.cols === b.cols && a.top === b.top && a.index === b.index && a.selected === b.selected && a.focused === b.focused && a.tab === b.tab && a.dim === b.dim)

/** Puts a column where another one is. */
function moveColumn(id: ColumnId, to: ColumnId) {
  const all = [...get().columns]
  const at = all.indexOf(to)
  all.splice(all.indexOf(id), 1)
  all.splice(at, 0, id)
  prefer({ columns: all })
}
const under: CollisionDetection = ({ droppableContainers, droppableRects, pointerCoordinates: p }) => {
  const over = p && droppableContainers.find((c) => { const r = droppableRects.get(c.id); return r && p.x >= r.left && p.x < r.right })
  return over ? [{ id: over.id }] : []
}
/** Dragging a heading moves its column. The keyboard does it with Alt and an arrow. */
function Heads({ children }: { children: ReactNode }) {
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 380, tolerance: 8 } }))
  return (
    <DndContext sensors={sensors} collisionDetection={under} autoScroll={false} accessibility={{ screenReaderInstructions: { draggable: '' }, announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined } }}
      onDragStart={() => document.body.classList.add('dragging')} onDragCancel={() => document.body.classList.remove('dragging')}
      onDragEnd={({ active, over }) => { document.body.classList.remove('dragging'); if (over && over.id !== active.id) moveColumn(active.id as ColumnId, over.id as ColumnId) }}>
      {children}
    </DndContext>
  )
}
function Head({ id, className, children, ...rest }: { id: string; className: string; children: ReactNode; 'aria-sort'?: 'ascending' | 'descending' | 'none' }) {
  const drag = useDraggable({ id })
  const drop = useDroppable({ id })
  const x = drag.transform?.x ?? 0
  return (
    <span role="columnheader" ref={(el) => { drag.setNodeRef(el); drop.setNodeRef(el) }} {...drag.listeners} onKeyDown={undefined} {...rest}
      className={className + (drag.isDragging ? ' lifted' : drop.isOver ? ' over' : '')} style={x ? { transform: `translateX(${x}px)` } : undefined}>{children}</span>
  )
}

export function List({ s }: { s: State }) {
  const { groups, matches } = shown(s)
  const tab = tabStop(s)
  const { scale, layout, touch } = useScreen()
  const pane = useRef<HTMLDivElement>(null)
  const [columnSizing, setSizing] = useState<ColumnSizingState>({})

  const columnOrder = useMemo(() => [...s.columns], [s.columns])
  const columnVisibility = useMemo(() => Object.fromEntries((Object.keys(COLUMNS) as ColumnId[]).map((c) => [c, !(layout === 'phone' ? NO_ROOM.phone.includes(c) : s.hidden.has(c) || NO_ROOM[layout].includes(c))])), [layout, s.hidden])
  const sorting = useMemo<SortingState>(() => s.sorts.map((x) => ({ id: x.by, desc: x.desc })), [s.sorts])
  const lines = useMemo(() => {
    const row = Math.round((layout === 'phone' ? 64 : touch ? 48 : 36) * scale)
    return groups.filter((g) => g.items.length).flatMap((g): Line[] => [
      { key: g.key, id: null, size: Math.round(40 * scale) },
      ...(s.collapsed.has(foldKey(s, g.key)) ? [] : g.items.map((i) => ({ key: `i${i.id}`, id: i.id, size: row }))),
    ])
  }, [groups, s.collapsed, s.group, layout, touch, scale])
  const head = layout === 'phone' ? 0 : Math.round(36 * scale)
  const rows = useRows(pane, lines, { head, pin: tab })

  const drawn = rows.drawn.flatMap((v) => { const { id } = lines[v.index]; return id === null ? [] : [s.items.get(id)!] })
  const table = useTable({
    // Only the rows near the screen. The table never has to know about the other 49,950.
    features, columns, data: drawn, getRowId: (i) => String(i.id),
    state: { sorting, columnSizing, columnVisibility, columnOrder },
    manualSorting: true, sortDescFirst: false, maxMultiSortColCount: 3, columnResizeMode: 'onChange',
    onColumnSizingChange: setSizing,
    onSortingChange: (u: Updater<SortingState>) => arrange({ sorts: (typeof u === 'function' ? u(sorting) : u).map((x) => ({ by: x.id as SortBy, desc: x.desc })) }),
  })
  const headers = table.getHeaderGroups()[0].headers
  const cols = headers.map((h) => h.id).join()
  const byId = table.getRowModel().rowsById
  const render = (row: TableRow<typeof features, Item>) => row.getVisibleCells().map((c) => <span key={c.id} role={c.column.id === 'title' ? 'rowheader' : 'gridcell'} className={`cell c-${c.column.id}`}><table.FlexRender cell={c} /></span>)
  const widths = { ...Object.fromEntries(headers.map((h) => [`--w-${h.id}`, `${h.getSize() / 16}rem`])), '--total': `${table.getTotalSize() / 16 + 3.25}rem` } as CSSProperties
  const total = (table.getTotalSize() + 52) * scale
  // Redrawn only when the columns stop or start to fit, not at every step while the room changes.
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setWide(total > e.contentRect.width + 1))
    watch.observe(pane.current!)
    return () => watch.disconnect()
  }, [total])
  const all = s.selected.size > 0 && s.selected.size >= inOrder(s).length && inOrder(s).every((i) => s.selected.has(i.id))

  /** The headings are one Tab stop: arrows move along them, Shift with an arrow changes a width. */
  const onHeadKey = (e: KeyboardEvent<HTMLElement>) => {
    const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!way) return
    e.preventDefault()
    e.stopPropagation()
    const h = headers.find((h) => h.id === (e.target as HTMLElement).dataset.head)
    if (e.shiftKey) return h && setSizing((z) => ({ ...z, [h.id]: Math.max(h.column.columnDef.minSize ?? 48, h.getSize() + way * 16) }))
    if (e.altKey) {
      const next = h && headers[headers.indexOf(h) + way]
      if (next) moveColumn(h.id as ColumnId, next.id as ColumnId)
      return
    }
    const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-head]')]
    stops[stops.indexOf(e.target as HTMLElement) + way]?.focus()
  }

  return (
    <Heads><div className={wide && layout !== 'phone' ? 'list wide' : 'list'} ref={pane} data-sy={head + 40 * scale} role="grid" aria-label="Items" aria-multiselectable="true" aria-rowcount={lines.length + 1} style={widths}>
      {layout !== 'phone' && (
        <div className="heads" role="row" aria-rowindex={1} onKeyDown={onHeadKey}>
          <span role="columnheader" className="check">
            <Checkbox aria-label="Select everything shown" isSelected={all} isIndeterminate={!all && s.selected.size > 0} onChange={() => set({ selected: all ? new Set() : new Set(inOrder().map((i) => i.id)) })}><i>{all ? <Check weight="bold" aria-hidden /> : <b />}</i></Checkbox>
          </span>
          {headers.map((h, n) => {
            const way = h.column.getIsSorted()
            const nth = s.sorts.length > 1 ? s.sorts.findIndex((x) => x.by === h.id) + 1 : 0
            return (
              <Head key={h.id} id={h.id} className={`head c-${h.id}`} aria-sort={way === 'asc' ? 'ascending' : way === 'desc' ? 'descending' : h.column.getCanSort() ? 'none' : undefined}>
                <button type="button" data-head={h.id} tabIndex={n ? -1 : 0} onClick={h.column.getToggleSortingHandler()} aria-disabled={!h.column.getCanSort() || undefined}>
                  <table.FlexRender header={h} />{way === 'asc' ? <SortUp weight="bold" aria-hidden /> : way === 'desc' ? <SortDown weight="bold" aria-hidden /> : null}{nth > 0 && <small><span className="sr">sort </span>{nth}</small>}
                </button>
                <i className={h.column.getIsResizing() ? 'grip on' : 'grip'} aria-hidden="true" onMouseDown={(e) => { e.stopPropagation(); h.getResizeHandler()(e) }} onTouchStart={(e) => { e.stopPropagation(); h.getResizeHandler()(e) }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={() => h.column.resetSize()} />
              </Head>
            )
          })}
        </div>
      )}
      <div className="rows" role="presentation" style={{ height: rows.height }}>
        {rows.drawn.map((v) => {
          const line = lines[v.index]
          if (line.id === null) {
            const g = groups.find((g) => g.key === line.key)!
            return <GroupHead key={line.key} s={s} g={g} index={v.index + 2} stuck={rows.heading === v.index} top={rows.tops[v.index] - head} head={head} />
          }
          const item = s.items.get(line.id)!
          return <Row key={line.key} row={byId[line.id]} item={item} cols={cols} top={rows.tops[v.index] - head} index={v.index + 2} render={render}
            editing={s.editing?.id === item.id ? (s.editing.fresh ? 'fresh' : 'rename') : null} selected={s.selected.has(item.id)} focused={s.focus === item.id} tab={tab === item.id} dim={!matches(item)} />
        })}
      </div>
    </div></Heads>
  )
}

export function FoldButton({ s, g }: { s: State; g: Group }) {
  return (
    <button type="button" aria-expanded={!s.collapsed.has(foldKey(s, g.key))} onClick={() => toggleFold(g.key)}>
      <Down weight="bold" aria-hidden />{s.group === 'status' && <StatusIcon status={g.key as Status} />}{g.label} <span className="count">{g.items.length.toLocaleString('en-GB')}</span>
    </button>
  )
}

/** What a group adds up to: how many are late, how much work it is, and when the last of it ends. */
function GroupHead({ s, g, index, stuck, top, head }: { s: State; g: Group; index: number; stuck: boolean; top: number; head: number }) {
  const { late, last: end, days } = totals(g.items)
  return (
    <div role="row" aria-rowindex={index} className={stuck ? 'group stuck' : 'group'} style={{ top: stuck ? head : top }}>
      <div role="gridcell" className="name"><h2><FoldButton s={s} g={g} /></h2></div>
      <p role="gridcell">{late > 0 && <b>{late.toLocaleString('en-GB')} late</b>}{days > 0 && <span>{days.toLocaleString('en-GB')} working days</span>}{end !== null && <span>{g.key === 'done' ? 'Last finished' : 'Ends'} {shortDate(toDay(end))}</span>}</p>
    </div>
  )
}
