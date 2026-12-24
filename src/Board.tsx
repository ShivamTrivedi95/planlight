import { memo, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { Dates, marks, Pick, Strip, type Marks } from './bits.tsx'
import type { Item, Status } from './data.ts'
import { startDrag, wasDrag } from './drag.ts'
import { StatusIcon } from './icons.tsx'
import { FoldButton, Shell } from './List.tsx'
import type { Snapshot } from './motion.ts'
import { arrange, commit, compare, foldKey, get, many, place, press, say, shown, tabStop, targets, undo, type State } from './store.ts'

const Card = memo(function Card({ item, lifted, grab, ...m }: { item: Item; lifted: boolean; grab: (e: PointerEvent, id: number) => void } & Marks) {
  if (!m.near) return <Shell item={item} className="card" tab={m.tab} shape />
  return (
    <div role="row" aria-selected={m.selected} tabIndex={m.tab ? 0 : -1} className={'card' + marks(m) + (lifted ? ' lifted' : '')} data-item={item.id} data-shape=""
      onFocus={() => place(item.id)} onContextMenu={(e) => wasDrag() && e.preventDefault()} onPointerDown={(e) => grab(e, item.id)} onClick={(e) => !wasDrag() && press(e, item.id)}>
      <CardBody item={item} tab={m.tab} />
    </div>
  )
})

const CardBody = ({ item, tab }: { item: Item; tab: boolean }) => (
  <>
    <span role="rowheader" className="title" data-title="">{item.title}</span>
    <span role="gridcell" className="c-owner"><Pick field="owner" item={item} tab={tab} /></span>
    <span role="gridcell" className="c-status"><Pick field="status" item={item} tab={tab} /></span>
    <span role="gridcell" className="c-priority"><Pick field="priority" item={item} tab={tab} /></span>
    <span role="gridcell" className="stream">{item.stream}</span>
    <span role="gridcell" className="c-dates"><Dates item={item} /></span>
    <Strip item={item} />
  </>
)

type Target = { key: string; index: number }

export function Board({ s }: { s: State }) {
  const { groups, matches } = shown(s)
  const tab = tabStop(s)
  const [drag, setDrag] = useState<{ ids: number[]; w: number } | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)

  const grab = useRef((e: PointerEvent, id: number) => {
    const card = e.currentTarget.getBoundingClientRect()
    const off = { x: e.clientX - card.left, y: e.clientY - card.top }
    let ids: number[] = []
    let to: Target | null = null
    let at = { x: card.left, y: card.top }
    const place = (x: number, y: number) => {
      at = { x: x - off.x, y: y - off.y }
      if (ghost.current) ghost.current.style.transform = `translate(${at.x}px, ${at.y}px) rotate(1deg)`
    }
    const clear = () => { setDrag(null); setTarget(null) }
    let over: HTMLElement | null = null
    startDrag(e, {
      scroll: () => ({ x: board.current, y: over?.querySelector<HTMLElement>('[data-sy]') }),
      start: (x, y) => {
        ids = targets(id)
        flushSync(() => setDrag({ ids, w: card.width }))
        place(x, y)
      },
      move: (x, y) => {
        place(x, y)
        const cols = [...board.current!.querySelectorAll<HTMLElement>('[data-col]')]
        over = cols.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left - 6 && x < r.right + 6 }) ?? null
        let next: Target | null = null
        if (over) {
          const key = over.dataset.col!
          const { sort } = get()
          const rest = shown().groups.find((g) => g.key === key)!.items.filter((i) => !ids.includes(i.id))
          let index: number
          if (sort === 'manual') {
            const cards = [...over.querySelectorAll<HTMLElement>('[data-item]')].filter((c) => !ids.includes(Number(c.dataset.item)))
            index = over.dataset.folded ? 0 : cards.filter((c) => { const r = c.getBoundingClientRect(); return y > r.top + r.height / 2 }).length
          } else {
            const mine = get().items.get(id)!
            index = rest.filter((i) => compare(sort)(i, mine) < 0).length
          }
          next = { key, index }
        }
        if (next?.key !== to?.key || next?.index !== to?.index) setTarget((to = next))
      },
      cancel: clear,
      end: () => {
        const drop = to
        if (drop) {
          const now = get()
          const rest = shown().groups.find((g) => g.key === drop.key)!.items.filter((i) => !ids.includes(i.id))
          const above = rest[drop.index - 1]?.order ?? (rest[0]?.order ?? 0) - 1
          const below = rest[drop.index]?.order ?? above + 1
          const patches = new Map(ids.map((i, n): [number, Partial<Item>] => [
            i, { [now.group]: drop.key, ...(now.sort === 'manual' && { order: above + ((below - above) * (n + 1)) / (ids.length + 1) }) },
          ]))
          const label = groups.find((g) => g.key === drop.key)!.label
          const changes = ids.filter((i) => now.items.get(i)![now.group] !== drop.key).length
          const from = new Map(ids.map((i, n) => [i, { x: at.x, y: at.y + n * 8 }])) as unknown as Snapshot
          const what = ids.length === 1 ? `“${now.items.get(id)!.title}”` : many(ids.length)
          flushSync(clear)
          if (commit(changes ? `${what} to ${label}` : `reorder ${what}`, patches, from)) {
            if (now.sort !== 'manual') say(`Cards are sorted by ${now.sort}, so it landed in order`, { label: 'Sort by hand', run: () => arrange({ sort: 'manual' }) })
            else if (changes) say(`Moved ${what} to ${label}`, { label: 'Undo', run: undo })
          }
          return
        }
        clear()
      },
    })
  }).current

  return (
    <div className="board" ref={board} data-sx="0" role="group" aria-label="Board">
      {groups.map((g) => {
        const folded = s.collapsed.has(foldKey(s, g.key))
        const here = target?.key === g.key
        const rest = drag ? g.items.filter((i) => !drag.ids.includes(i.id)) : g.items
        const before = here ? rest[target.index]?.id : undefined
        return (
          <section key={g.key} aria-label={`${g.label}, ${g.items.length}`} className={'col' + (folded ? ' folded' : '') + (here ? ' over' : '')} data-col={g.key} data-folded={folded || undefined}>
            <h2>{s.group === 'status' && !folded && <StatusIcon status={g.key as Status} />}<FoldButton s={s} g={g} /></h2>
            {!folded && (
              <div className="cards" data-sy="0" role={g.items.length ? 'grid' : undefined} aria-label={g.items.length ? g.label : undefined} aria-multiselectable={g.items.length ? true : undefined}>
                {g.items.map((i) => (
                  <div key={i.id} className={before === i.id ? 'slot here' : 'slot'}>
                    <Card item={i} grab={grab} lifted={!!drag?.ids.includes(i.id)} selected={s.selected.has(i.id)} focused={s.focus === i.id} tab={tab === i.id} dim={!matches(i)} near={s.near.has(i.id)} />
                  </div>
                ))}
                <div className={here && before === undefined ? 'slot here last' : 'slot last'} />
                {!g.items.length && <p className="none">Nothing here</p>}
              </div>
            )}
          </section>
        )
      })}
      {drag && (
        <div className="ghost" aria-hidden="true" ref={ghost} style={{ width: drag.w }}>
          <div className="card"><CardBody item={s.items.get(drag.ids[0])!} tab={false} /></div>
          {drag.ids.length > 1 && <b>{drag.ids.length}</b>}
        </div>
      )}
    </div>
  )
}
