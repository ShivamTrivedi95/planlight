import { memo, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { marks, type Marks } from './bits.tsx'
import { STATUS_NAMES, type Item } from './data.ts'
import { dayNumber, monthName, range, shortDate, toDay, TODAY, toWork, toWorkBack } from './dates.ts'
import { startDrag, wasDrag } from './drag.ts'
import { Button, ToggleButton, Toolbar } from 'react-aria-components'
import { Chain, Flag, Minus, Plus, StatusIcon, Today } from './icons.tsx'
import { FoldButton, Shell } from './List.tsx'
import { isLate } from './query.ts'
import { followers, reschedule, slack, type Span } from './schedule.ts'
import { gridSizes, screen, useScreen } from './screen.ts'
import { foldKey, get, goTo, launch as launchOf, place, press, set, setSpans, shown, tabStop, targets, type State } from './store.ts'

type Mode = 'move' | 'start' | 'end'
type Drag = { id: number; mode: Mode; seeds: Map<number, Span>; moved: Map<number, Span> }

/** The first day drawn. Fixed, so nothing shifts sideways while you work. */
let origin = 0
/** Where the Gantt was scrolled to, so coming back returns to the same dates. */
let lastDay: number | null = null
/** For the keyboard shortcuts in App. */
export const ganttTools = { zoom: (_by: number) => {}, today: () => {} }

const calendar = (s: Span) => ({ from: toDay(s.start), to: toDay(s.start + s.len - 1) + 1 })

const Bar = memo(function Bar(p: { item: Item; start: number; len: number; zoom: number; critical: boolean; about: string; grab: (e: PointerEvent, id: number, mode: Mode) => void } & Marks) {
  const { item, zoom } = p
  const { from, to } = calendar(p)
  const w = (to - from) * zoom
  const inside = !item.milestone && w > item.title.length * 7.3 * screen().scale + 22 * screen().scale
  const cls = `bar ${item.status}` + marks(p) + (item.milestone ? ' milestone' : '') + (inside ? '' : ' outside') + (p.critical ? ' critical' : '') + (isLate({ ...item, start: p.start, len: p.len }) ? ' overdue' : '')
  return (
    <div className={cls} data-shape="" style={{ left: `calc(var(--names) + ${(from - origin) * zoom}px)`, width: item.milestone ? 20 * screen().scale : Math.max(w - 2, 5) }} role="gridcell" aria-label={`${item.title}: ${p.about}`}
      onPointerDown={(e) => p.grab(e, item.id, 'move')} onClick={(e) => { e.stopPropagation(); if (!wasDrag()) press(e, item.id) }}>
      {item.milestone && <Flag weight="fill" aria-hidden />}
      <span className="title" data-title="">{item.title}</span>
      {!item.milestone && <><i className="edge start" onPointerDown={(e) => { e.stopPropagation(); p.grab(e, item.id, 'start') }} /><i className="edge end" onPointerDown={(e) => { e.stopPropagation(); p.grab(e, item.id, 'end') }} /></>}
    </div>
  )
})

export function Gantt({ s }: { s: State }) {
  const { groups, matches } = shown(s)
  const pane = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const view = useScreen()
  const { head: HEAD, group: GROUP, row: ROW, names } = gridSizes(view)
  const zoom = s.zoom * view.scale
  const tab = tabStop(s)
  const waiting = useMemo(() => followers(s.items), [s.items])

  const last = useMemo(() => {
    let min = Infinity
    let max = -Infinity
    for (const i of s.items.values()) if (i.start !== null) { min = Math.min(min, i.start); max = Math.max(max, i.start + i.len) }
    if (!origin) origin = toDay(Math.floor(min / 5) * 5) - 28
    return toDay(max) + 90
  }, [s.items])
  const width = (last - origin) * zoom

  const calm = useMemo(() => (s.critical ? slack(s.items) : null), [s.critical, s.items])
  const isCritical = (i: Item) => calm?.get(i.id) === 0 && i.status !== 'done'

  // Where each row is, for the lines between bars.
  const rows = useMemo(() => {
    const y = new Map<number, number>()
    let at = HEAD
    for (const g of groups) {
      if (!g.items.length) continue
      at += GROUP
      if (!s.collapsed.has(foldKey(s, g.key))) for (const i of g.items) { y.set(i.id, at + ROW / 2); at += ROW }
    }
    return { y, height: at }
  }, [groups, s.collapsed, s.group, HEAD, GROUP, ROW])

  const span = (i: Item): Span | null => drag?.moved.get(i.id) ?? (i.start === null ? null : { start: i.start, len: i.len })

  useLayoutEffect(() => {
    const p = pane.current!
    p.scrollLeft = lastDay === null ? (TODAY - origin) * zoom - (p.clientWidth - names) * 0.35 : (lastDay - origin) * zoom
    return () => { lastDay = origin + p.scrollLeft / (get().zoom * screen().scale) }
    // Only when the Gantt opens.
  }, [])

  // Zooming keeps the day under the pointer where it is.
  const keep = useRef<{ day: number; x: number } | null>(null)
  const zoomTo = (next: number, x?: number) => {
    const p = pane.current!
    const names = Number(p.dataset.sx)
    const at = x === undefined ? (p.clientWidth - names) / 2 : x - p.getBoundingClientRect().left - names
    keep.current = { day: (p.scrollLeft + at) / (get().zoom * screen().scale), x: at }
    set({ zoom: Math.max(3, Math.min(44, next)) })
  }
  useLayoutEffect(() => {
    if (keep.current) pane.current!.scrollLeft = keep.current.day * zoom - keep.current.x
    keep.current = null
  }, [zoom])
  useLayoutEffect(() => {
    const p = pane.current!
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoomTo(get().zoom * Math.exp(-e.deltaY / 400), e.clientX)
    }
    p.addEventListener('wheel', wheel, { passive: false })
    return () => p.removeEventListener('wheel', wheel)
  }, [])

  const grab = useRef((e: PointerEvent, id: number, mode: Mode) => {
    const p = pane.current!
    const begin = { x: e.clientX, left: p.scrollLeft }
    let now: Drag | null = null
    let shift: number | null = null
    startDrag(e, {
      scroll: () => ({ x: p, padX: Number(p.dataset.sx) }),
      move: (x, y) => {
        if (tip.current) tip.current.style.transform = `translate(${Math.min(x + 14, innerWidth - 290 * screen().scale)}px, ${Math.min(y + 18, innerHeight - 110 * screen().scale)}px)`
        const days = Math.round((x - begin.x + p.scrollLeft - begin.left) / (get().zoom * screen().scale))
        if (days === shift) return
        shift = days
        const { items } = get()
        const item = items.get(id)!
        const was = { start: item.start!, len: item.len }
        const seeds = new Map<number, Span>()
        if (mode === 'move') {
          const by = toWork(toDay(was.start) + days) - was.start
          for (const i of targets(id)) { const t = items.get(i)!; if (t.start !== null) seeds.set(i, { start: t.start + by, len: t.len }) }
        } else if (mode === 'end') {
          seeds.set(id, { start: was.start, len: Math.max(1, toWorkBack(toDay(was.start + was.len - 1) + days) - was.start + 1) })
        } else {
          const start = Math.min(toWork(toDay(was.start) + days), was.start + was.len - 1)
          seeds.set(id, { start, len: was.start + was.len - start })
        }
        setDrag((now = { id, mode, seeds, moved: reschedule(items, seeds) }))
      },
      cancel: () => setDrag(null),
      end: () => { if (now?.moved.size) setSpans(now.seeds); setDrag(null) },
    })
  }).current

  const lines = useMemo(() => {
    const out: { key: string; d: string; kind: string }[] = []
    const edge = (a: Item, b: Item, kind: string) => {
      const [sa, sb, ya, yb] = [span(a), span(b), rows.y.get(a.id), rows.y.get(b.id)]
      if (!sa || !sb || ya === undefined || yb === undefined) return
      const x1 = (calendar(sa).to - origin) * zoom - 2
      const x2 = (calendar(sb).from - origin) * zoom
      const down = yb > ya ? 1 : -1
      const broken = sb.start < sa.start + sa.len
      const d = x2 - x1 > 14
        ? `M${x1} ${ya}H${x2 - 11}q4 0 4 ${4 * down}V${yb - 4 * down}q0 ${4 * down} 4 ${4 * down}H${x2 - 1}`
        : `M${x1} ${ya}h5q4 0 4 ${4 * down}V${yb - 17 * down}q0 ${4 * down} -4 ${4 * down}H${x2 - 8}q-4 0 -4 ${4 * down}V${yb - 4 * down}q0 ${4 * down} 4 ${4 * down}H${x2 - 1}`
      out.push({ key: `${a.id}-${b.id}`, d, kind: broken && b.status !== 'done' ? 'broken' : kind })
    }
    const seen = drag?.id ?? s.focus
    if (seen !== null) {
      const me = s.items.get(seen)!
      for (const d of me.deps) edge(s.items.get(d)!, me, 'near')
      for (const f of waiting.get(seen) ?? []) edge(me, s.items.get(f)!, 'near')
    }
    if (calm)
      for (const b of s.items.values()) {
        if (!isCritical(b)) continue
        for (const d of b.deps) {
          const a = s.items.get(d)!
          if (isCritical(a) && !(seen === a.id || seen === b.id)) edge(a, b, 'critical')
        }
      }
    return out
  }, [s.items, s.focus, drag, rows, zoom, calm])

  /** Goes to the first unfinished item in the chain, so there is something to follow. */
  const showChain = () => {
    set({ critical: !s.critical })
    if (s.critical) return
    const spare = slack(s.items)
    const chain = [...s.items.values()].filter((i) => i.status !== 'done' && spare.get(i.id) === 0).sort((a, b) => a.start! - b.start!)
    if (chain[0]) goTo(chain[0].id)
  }

  const today = () => { const p = pane.current!; p.scrollTo({ left: (TODAY - origin) * zoom - (p.clientWidth - names) * 0.35, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  useLayoutEffect(() => { ganttTools.zoom = (by) => zoomTo(get().zoom * by); ganttTools.today = today })

  /** Everything the picture says about a bar, in words. */
  const about = (i: Item, at: Span) => [
    range(at.start, at.len), `${at.len} working ${at.len === 1 ? 'day' : 'days'}`, STATUS_NAMES[i.status], isLate({ ...i, ...at }) && 'late',
    i.deps.length > 0 && `waits for ${i.deps.length}`, waiting.has(i.id) && `holds up ${waiting.get(i.id)!.length}`, isCritical(i) && 'decides launch day',
  ].filter(Boolean).join(', ')

  const undated = groups.reduce((n, g) => n + g.items.filter((i) => i.start === null).length, 0)
  const launch = launchOf(s)
  const launchTo = drag?.moved.get(launch.id)
  const dragged = drag && (drag.seeds.get(drag.id) ?? null)
  const pushed = drag ? [...drag.moved.keys()].filter((id) => !drag.seeds.has(id)).length : 0

  return (
    <div className="gantt-wrap">
      <div className="gantt" ref={pane} data-sy={HEAD + GROUP} data-sx={names} role="grid" aria-label="Gantt chart" aria-multiselectable="true"
        style={{ '--day': `${zoom}px`, '--head': `${HEAD}px`, '--group': `${GROUP}px`, '--row': `${ROW}px`, '--names': `${names}px` } as React.CSSProperties}>
        <div className={drag ? 'canvas moving' : 'canvas'} style={{ width: `calc(var(--names) + ${width}px)`, minHeight: '100%' }}>
          <Scale last={last} zoom={zoom} undated={undated} />
          <div className="days" aria-hidden="true">
            <i className="today" style={{ left: (TODAY - origin + 0.5) * zoom }} />
          </div>
          <svg className="lines" width={width} height={rows.height} aria-hidden="true">
            <defs><marker id="tip" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 6 3 0 6z" fill="context-stroke" /></marker></defs>
            {lines.map((l) => <path key={l.key} d={l.d} className={l.kind} markerEnd="url(#tip)" />)}
          </svg>
          {groups.map((g) => g.items.length > 0 && (
            <div key={g.key} role="rowgroup" aria-label={g.label}>
              <div role="row" className="group"><div role="gridcell" className="name"><h2><FoldButton s={s} g={g} /></h2></div><Extent items={g.items} zoom={zoom} /></div>
              {!s.collapsed.has(foldKey(s, g.key)) && g.items.map((i) => {
                if (!s.near.has(i.id)) return <Shell key={i.id} item={i} className="lane" tab={tab === i.id} />
                const at = span(i)
                const m = { selected: s.selected.has(i.id), focused: s.focus === i.id, tab: tab === i.id, dim: !matches(i) || (!!calm && !isCritical(i)), near: true }
                const was = drag?.moved.has(i.id) && i.start !== null ? calendar({ start: i.start, len: i.len }) : null
                return (
                  <div key={i.id} role="row" aria-selected={m.selected} tabIndex={m.tab ? 0 : -1} className={'lane' + marks(m)} data-item={i.id}
                    onFocus={() => place(i.id)} onContextMenu={(e) => wasDrag() && e.preventDefault()} onClick={(e) => !wasDrag() && press(e, i.id)}>
                    <div role="rowheader" className="label" data-name=""><StatusIcon status={i.status} /><span className="title">{i.title}</span></div>
                    {!at && <span role="gridcell" className="undated">No dates yet</span>}
                    {was && <i className="was" style={{ left: `calc(var(--names) + ${(was.from - origin) * zoom}px)`, width: i.milestone ? 20 * view.scale : (was.to - was.from) * zoom - 2 }} />}
                    {at && <Bar item={i} start={at.start} len={at.len} zoom={zoom} critical={isCritical(i)} about={about(i, at)} grab={grab} {...m} />}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="tip" ref={tip} hidden={!drag}>
        {dragged && <><b>{range(dragged.start, dragged.len)}</b> · {dragged.len} working {dragged.len === 1 ? 'day' : 'days'}</>}
        {pushed > 0 && <p>Pushes {pushed} {pushed === 1 ? 'item' : 'items'} waiting for it</p>}
        {launchTo && <p className="bad">Launch moves to {shortDate(toDay(launchTo.start))}, {launchTo.start - launch.start!} working days later</p>}
      </div>
      <Toolbar className="tools" aria-label="Gantt tools">
        <ToggleButton isSelected={s.critical} onChange={showChain}><Chain weight="bold" aria-hidden />What decides launch day</ToggleButton>
        <Button onPress={today}><Today weight="bold" aria-hidden />Today</Button>
        <Button aria-label="Zoom out" onPress={() => zoomTo(s.zoom / 1.4)}><Minus weight="bold" aria-hidden /></Button>
        <Button aria-label="Zoom in" onPress={() => zoomTo(s.zoom * 1.4)}><Plus weight="bold" aria-hidden /></Button>
      </Toolbar>
    </div>
  )
}

/** The stretch of time a whole group covers. */
const Extent = memo(function Extent({ items, zoom }: { items: Item[]; zoom: number }) {
  let from = Infinity
  let to = -Infinity
  for (const i of items) if (i.start !== null) { from = Math.min(from, i.start); to = Math.max(to, i.start + i.len - 1) }
  if (to < from) return null
  const c = calendar({ start: from, len: to - from + 1 })
  return <i className="extent" aria-hidden="true" style={{ left: `calc(var(--names) + ${(c.from - origin) * zoom}px)`, width: (c.to - c.from) * zoom }} />
})

const Scale = memo(function Scale({ last, zoom, undated }: { last: number; zoom: number; undated: number }) {
  const months: { day: number; n: number }[] = []
  const ticks: number[] = []
  const near = zoom / screen().scale
  const every = near >= 24 ? 1 : near >= 5 ? 7 : 0
  for (let d = origin; d < last; d++) {
    const name = monthName(d)
    if (!months.length || monthName(d - 1) !== name) months.push({ day: d, n: 0 })
    months.at(-1)!.n++
    if (every && (d - origin) % every === 0) ticks.push(d)
  }
  return (
    <div className="scale" aria-hidden="true">
      <div className="corner">{undated > 0 ? `${undated} without dates` : 'Name'}</div>
      {months.map((m) => <div key={m.day} className="month" style={{ width: m.n * zoom }}><span>{monthName(m.day)}</span></div>)}
      {ticks.map((d) => <i key={d} className={d === TODAY ? 'now' : (d + 3) % 7 > 4 ? 'off' : ''} style={{ left: `calc(var(--names) + ${(d - origin) * zoom}px)`, width: every * zoom }}>{dayNumber(d)}</i>)}
      <i className="now flag" style={{ left: `calc(var(--names) + ${(TODAY - origin + 0.5) * zoom}px)` }}>Today</i>
    </div>
  )
})
