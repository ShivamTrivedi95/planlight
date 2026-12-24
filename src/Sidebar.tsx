import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button, Dialog, Menu, MenuItem, MenuTrigger, Modal, ModalOverlay, Popover, Separator } from 'react-aria-components'
import { Avatar } from './bits.tsx'
import { totals } from './engine/arrange.ts'
import { demoPlan, largePlan } from './engine/demo.ts'
import { STATUSES, STATUS_NAMES, type Items } from './engine/items.ts'
import { placeOf, places, type Place } from './engine/places.ts'
import { exportShown } from './files.ts'
import { All, Down, Lamp, Late, Load, NoDates, NoOwner, Plus, Save, Search, Stack, Week } from './icons.tsx'
import { useScreen } from './screen.ts'
import { addItem, openPlan, prefer, set, setFilter, type State } from './store.ts'
import { VERSION } from './versions.ts'

const ICONS: Record<string, ReactNode> = { all: <All aria-hidden />, late: <Late aria-hidden />, week: <Week aria-hidden />, unowned: <NoOwner aria-hidden />, undated: <NoDates aria-hidden /> }
const FEW = 8
const SECTIONS = ['teams', 'people'] as const
type SectionId = (typeof SECTIONS)[number]
const n = (x: number) => x.toLocaleString('en-GB')

/** Pinned beside the work where there's room. Anywhere else it slides in over it, and leaves once you've chosen. */
export function Sidebar({ s }: { s: State }) {
  const { wide } = useScreen()
  const inside = <Inside name={s.name} items={s.items} owners={s.owners} streams={s.streams} filter={s.filter} folded={s.foldedSections} over={!wide} />
  // It stays in the page while closed, out of reach, so it can leave as smoothly as it arrives.
  if (wide) return <div className="slot" data-closed={s.sidebar ? undefined : ''}><aside className="sidebar" aria-label="Sidebar" inert={!s.sidebar}>{inside}</aside></div>
  return (
    <ModalOverlay className="scrim" isDismissable isOpen={s.drawer} onOpenChange={(drawer) => set({ drawer })}>
      <Modal className="drawer"><Dialog aria-label="Sidebar" className="sidebar">{inside}</Dialog></Modal>
    </ModalOverlay>
  )
}

type Props = Pick<State, 'name' | 'items' | 'owners' | 'streams' | 'filter'> & { folded: State['foldedSections']; over: boolean }

/** Drawn again only when the plan or the filter changes, not each time you move between items. */
const Inside = memo(function Inside({ name, items, owners, streams, filter, folded, over }: Props) {
  const all = places({ items, owners, streams })
  const here = placeOf(all, filter)?.id
  // Tab stops here once. Arrows go up and down, the same as in the items.
  const [at, setAt] = useState<string | null>(null)
  const [more, setMore] = useState<ReadonlySet<string>>(new Set())
  // Where you are is never hidden behind "Show all".
  const cut = (id: SectionId) => (more.has(id) || all[id].length <= FEW + 1 ? all[id] : all[id].filter((p, k) => k < FEW || p.id === here))
  const inReach = [...all.views.map((p) => p.id), ...SECTIONS.flatMap((id) => [id, ...(folded.has(id) ? [] : [...cut(id).map((p) => p.id), `more ${id}`])])]
  const tab = [at, here].find((id) => id && inReach.includes(id)) ?? 'all'
  const nav = useRef<HTMLElement>(null)

  /** Over the work, the sidebar leaves first and gives focus back. What you asked for goes after that. */
  const run = (what: () => void) => { if (!over) return what(); set({ drawer: false }); setTimeout(what, 60) }

  const buttons = () => [...nav.current!.querySelectorAll<HTMLElement>('button')].filter((b) => !b.closest('[inert]'))
  const move = (e: KeyboardEvent) => {
    const stops = buttons()
    const now = stops.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: stops.length - 1 }[e.key]
    if (now < 0 || to === undefined || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    stops[Math.max(0, Math.min(stops.length - 1, to))].focus()
  }
  const stop = (id: string) => ({ excludeFromTabOrder: id !== tab, onFocus: () => setAt(id) })

  const link = (p: Place, icon: ReactNode) => (
    <li key={p.id}>
      <Button className={`place ${p.id === 'late' && p.count ? 'late' : ''}`} aria-current={p.id === here ? 'true' : undefined} {...stop(p.id)} onPress={() => { setFilter(p.filter); if (over) set({ drawer: false }) }}>
        {icon}<span className="name" title={`${p.name}: ${n(p.done)} of ${n(p.count)} done${p.late ? `, ${n(p.late)} late` : ''}`}>{p.name}</span><small>{n(p.count)}</small>
      </Button>
    </li>
  )
  const section = (id: SectionId, title: string, icon: (p: Place) => ReactNode) => all[id].length > 0 && (
    <section>
      <h2><Button aria-expanded={!folded.has(id)} {...stop(id)} onPress={() => foldSection(id)}><Down weight="bold" aria-hidden />{title}</Button></h2>
      <div className="fold" data-closed={folded.has(id) ? '' : undefined} inert={folded.has(id)}><ul>
        {cut(id).map((p) => link(p, icon(p)))}
        {cut(id).length < all[id].length && <li><Button className="place more" {...stop(`more ${id}`)} onPress={() => showAll(id)}><span className="name">Show all {n(all[id].length)}</span></Button></li>}
      </ul></div>
    </section>
  )
  /** The first of the new names takes the button's place, and focus with it. */
  const showAll = (id: SectionId) => {
    const k = buttons().indexOf(document.activeElement as HTMLElement)
    flushSync(() => setMore(new Set([...more, id])))
    if (k >= 0) buttons()[k]?.focus()
  }

  return (
    <>
      <MenuTrigger>
        <Button className="plan"><i aria-hidden="true">{[...name][0]?.toUpperCase()}</i><b>{name}</b><Down weight="bold" aria-hidden /></Button>
        <Popover className="pop" offset={4} placement="bottom start">
          <Menu aria-label="Plan">
            <MenuItem onAction={() => run(() => set({ dialog: 'import' }))}><Load aria-hidden />Import a spreadsheet</MenuItem>
            <MenuItem onAction={() => run(exportShown)}><Save aria-hidden />Save what’s shown as CSV</MenuItem>
            <Separator />
            <MenuItem onAction={() => run(() => openPlan(demoPlan()))}><Lamp aria-hidden />Open the lamp launch</MenuItem>
            <MenuItem onAction={() => run(() => openPlan(largePlan()))}><Stack aria-hidden />Open 50,000 items</MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      <div className="first">
        <Button className="place" onPress={() => run(() => set({ dialog: 'commands' }))}><Search aria-hidden /><span className="name">Search</span><kbd>Ctrl K</kbd></Button>
        <Button className="place" onPress={() => run(addItem)}><Plus aria-hidden /><span className="name">New item</span><kbd>N</kbd></Button>
      </div>
      <nav ref={nav} aria-label="Places in this plan" onKeyDown={move}>
        <ul>{all.views.map((p) => link(p, ICONS[p.id]))}</ul>
        {section('teams', 'Teams', (p) => <i className="ring" aria-hidden="true" style={{ '--done-part': p.count ? p.done / p.count : 0 } as CSSProperties} />)}
        {section('people', 'People', (p) => <Avatar owner={p.name} />)}
      </nav>
      <Progress items={items} go={(f) => { setFilter(f); if (over) set({ drawer: false }) }} />
      <Button className="version" onPress={() => run(() => set({ dialog: 'versions' }))}><img src="./favicon.svg" alt="" />Steadline <span className="quiet">{VERSION}</span><span className="quiet end">What’s new</span></Button>
    </>
  )
})

const foldSection = (id: SectionId) => prefer((s) => {
  const foldedSections = new Set(s.foldedSections)
  if (!foldedSections.delete(id)) foldedSections.add(id)
  return { foldedSections }
})

/** How the whole plan stands. Each part is a filter, so a number you wonder about is one click from its items. */
function Progress({ items, go }: { items: Items; go: (filter: string) => void }) {
  const { status, done } = totals(items)
  if (!items.size) return null
  return (
    <div className="standing">
      <p>{n(done)} of {n(items.size)} done</p>
      <div className="progress" role="group" aria-label="Progress">
        {[...STATUSES].reverse().map((st) => <Button key={st} className={st} style={{ flexGrow: status[st] }} aria-label={`${n(status[st])} ${STATUS_NAMES[st].toLowerCase()}, show them`} onPress={() => go(`status:${STATUS_NAMES[st].toLowerCase().replaceAll(' ', '')}`)} />)}
      </div>
    </div>
  )
}
