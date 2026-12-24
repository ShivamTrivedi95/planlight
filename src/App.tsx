import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, Dialog, Modal, ModalOverlay, Toolbar } from 'react-aria-components'
import { Board } from './Board.tsx'
import { Choose, Drop, IconButton, Messages, PickMenu, Toggle, Views } from './controls.tsx'
import { SORT_NAMES, totals, type GroupBy, type SortBy } from './engine/arrange.ts'
import { shortDate, toDay, TODAY, TODAY_WORK } from './engine/dates.ts'
import { placeOf, places } from './engine/places.ts'
import { onCopy, onPaste } from './files.ts'
import { Filter } from './Filter.tsx'
import { Close, Columns, Delete, Flag, Help, Late, Options, Redo, Search, Side, Undo } from './icons.tsx'
import { KEYS, onKey } from './keys.ts'
import { Commands, fetchRest, Gantt, ImportDialog, Overview, Panel, Versions } from './later.tsx'
import { List } from './List.tsx'
import { reveal, settings } from './motion.ts'
import { useScreen } from './screen.ts'
import { Sidebar } from './Sidebar.tsx'
import { arrange, closeItem, COLUMNS, get, goTo, launch, openMenu, prefer, redo, removeItems, set, setFilter, shown, sortBy, toggleSidebar, undo, useStore, type State } from './store.ts'
import { setTheme, useTheme, type Theme } from './theme.ts'

const GROUPS: Record<GroupBy, string> = { status: 'Status', stream: 'Team', owner: 'Owner' }

/** First and last day of the plan, so every time strip is drawn to the same scale. */
function planned(s: State) {
  const { first, last } = totals(s.items)
  const from = toDay(first ?? TODAY_WORK)
  return { '--plan-from': from, '--plan-days': toDay(last ?? TODAY_WORK) + 1 - from, '--today': TODAY + 0.5 } as CSSProperties
}

export function App() {
  const s = useStore()
  const { layout, fold, wide } = useScreen()
  const { count } = shown(s)
  const theme = useTheme()
  useEffect(() => { document.title = `${s.name} · Steadline` }, [s.name])

  useEffect(() => {
    fetchRest()
    addEventListener('keydown', onKey)
    addEventListener('copy', onCopy)
    addEventListener('paste', onPaste)
    return () => { removeEventListener('keydown', onKey); removeEventListener('copy', onCopy); removeEventListener('paste', onPaste) }
  }, [])
  // Folding, unfolding and turning the device keep your place too.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const id = requestAnimationFrame(() => { const { focus } = get(); if (focus !== null) reveal(focus) })
    return () => cancelAnimationFrame(id)
  }, [layout, fold])

  const picked = [...s.selected]
  const { late } = totals(s.items)
  const beside = wide && s.sidebar
  // With the sidebar there, the plan's name is in it, and the heading says which part of the plan this is.
  const heading = beside ? (placeOf(places(s), s.filter)?.name ?? 'Filtered items') : s.name
  const end = launch(s)
  const open = s.open !== false && s.focus !== null
  const arranging = (
    <>
      <Choose label="Group" value={s.group} options={GROUPS} onChange={(group) => arrange({ group })} />
      <Choose label="Sort" value={s.sorts[0]?.by ?? 'manual'} options={SORT_NAMES} onChange={(by: SortBy) => sortBy(by)} />
    </>
  )

  return (
    <>
      <div className="app" style={planned(s)}>
        <button className="skip" onClick={() => document.querySelector<HTMLElement>('#stage [data-item][tabindex="0"]')?.focus()}>Skip to the items</button>
        <Sidebar s={s} />
        <div className="desk">
        <header className="top">
          <div className="who">
            <IconButton label={beside ? 'Hide sidebar' : 'Show sidebar'} keys="[" expanded={wide ? s.sidebar : s.drawer} onPress={toggleSidebar}><Side aria-hidden /></IconButton>
            <h1 key={heading} title={heading}>{heading}</h1>
            {end && <Button className="fact" onPress={() => goTo(end.id)}><Flag weight="fill" aria-hidden /><span className="sr">{s.goal === null ? 'Ends' : 'Launch day'}: </span>{end.start === null ? 'No date' : shortDate(toDay(end.start + end.len - 1))}</Button>}
            {!beside && late > 0 && <Button className="fact late" onPress={() => setFilter('is:late')}><Late weight="fill" aria-hidden />{late.toLocaleString('en-GB')} late</Button>}
          </div>
          {layout !== 'phone' && <Views view={s.view} />}
          <div className="end">
            {!beside && layout !== 'phone' && <IconButton label="Commands" keys="Ctrl K" onPress={() => set({ dialog: 'commands' })}><Search weight="bold" aria-hidden /></IconButton>}
            <IconButton label="Undo" keys="Z" isDisabled={!s.past.length} onPress={undo}><Undo weight="bold" aria-hidden /></IconButton>
            {layout !== 'phone' && <IconButton label="Redo" keys="Shift Z" isDisabled={!s.future.length} onPress={redo}><Redo weight="bold" aria-hidden /></IconButton>}
            <Drop label="Options" icon={<Options weight="bold" aria-hidden />}>
              <div className="options">
                {layout === 'phone' && arranging}
                <Choose<Theme> label="Theme" value={theme} options={{ system: 'Same as device', light: 'Light', dark: 'Dark' }} onChange={setTheme} />
                <Toggle isSelected={s.letters} onChange={(letters) => prefer({ letters })}>Single-letter shortcuts</Toggle>
                <Movement />
              </div>
            </Drop>
            <Drop label="Things to try, and shortcuts" keys="?" icon={<Help weight="bold" aria-hidden />} isOpen={s.guide} onOpenChange={(guide) => set({ guide })}><Guide /></Drop>
          </div>
        </header>
        <div className="bar-row" role="region" aria-label="Filter and arrange">
          <Filter s={s} />
          {layout !== 'phone' && arranging}
          {s.view === 'list' && layout === 'desktop' && <Drop label="Columns" icon={<Columns aria-hidden />}><ColumnPicker s={s} /></Drop>}
        </div>
        <main>
          <div id="stage">
            {!count ? <div className="empty">{s.filter ? <><p>Nothing matches “{s.filter}”.</p><Button className="soft" onPress={() => setFilter('')}>Clear the filter</Button></> : <><p>This plan is empty. Press N to add the first item.</p><Button className="soft" onPress={() => set({ dialog: 'import' })}>Import a spreadsheet</Button></>}</div>
              : s.view === 'list' ? <List s={s} /> : s.view === 'board' ? <Board s={s} /> : <Gantt s={s} />}
          </div>
          {open && !fold && layout === 'desktop' && <aside className="side" aria-label="Item"><Panel s={s} /></aside>}
        {picked.length > 0 && (
          <Toolbar className="bulk" aria-label="Selected items">
            <b>{picked.length.toLocaleString('en-GB')} selected</b>
            {(['status', 'priority', 'owner'] as const).map((f) => <Button key={f} onPress={(e) => openMenu(f, picked, e.target)}>{f[0].toUpperCase() + f.slice(1)}</Button>)}
            <Button aria-label="Delete selected" onPress={() => removeItems(picked)}><Delete weight="bold" aria-hidden /></Button>
            <Button aria-label="Clear selection" onPress={() => set({ selected: new Set() })}><Close weight="bold" aria-hidden /></Button>
          </Toolbar>
        )}
        </main>
        {layout === 'phone' && <nav aria-label="Views"><Views view={s.view} /></nav>}
        <Messages />
        </div>
      </div>
      {fold && <aside className="second" aria-label={open ? 'Item' : 'Overview'}>{open ? <Panel s={s} /> : <Overview s={s} />}</aside>}
      {!fold && layout !== 'desktop' && (
        <ModalOverlay className="scrim" isDismissable isOpen={open} onOpenChange={(o) => !o && closeItem()}>
          <Modal className="sheet"><Dialog aria-label="Item">{open && <Panel s={s} />}</Dialog></Modal>
        </ModalOverlay>
      )}
      <PickMenu s={s} />
      {s.dialog === 'commands' && <Commands s={s} />}
      {s.dialog === 'versions' && <Versions s={s} />}
      {s.dialog === 'import' && <ImportDialog s={s} />}
    </>
  )
}

function ColumnPicker({ s }: { s: State }) {
  return (
    <div className="options">
      {s.columns.filter((c) => c !== 'title').map((c) => (
        <Toggle key={c} isSelected={!s.hidden.has(c)} onChange={(on) => { const hidden = new Set(s.hidden); if (on) hidden.delete(c); else hidden.add(c); prefer({ hidden }) }}>{COLUMNS[c]}</Toggle>
      ))}
    </div>
  )
}

function Movement() {
  const [travel, setTravel] = useState(settings.travel)
  return <Toggle isSelected={travel} onChange={(v) => setTravel((settings.travel = v))}>Your item moves between views</Toggle>
}

function Guide() {
  return (
    <div className="guide">
      <h2>Things to try</h2>
      <ol>
        <li>Press Ctrl K and open 50,000 items. Scroll, sort and filter them.</li>
        <li>Type “kof” in the filter, then “due” and pick a suggestion.</li>
        <li>Press N and name an item. Delete it, then undo.</li>
        <li>Drag a column heading to another place, and sort by two columns with Shift and a click.</li>
        <li>Import a CSV of your own, or copy rows from a spreadsheet and paste them here.</li>
      </ol>
      <h2>Keyboard</h2>
      {KEYS.map(([title, rows]) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>{rows.map(([k, what]) => <div key={k}><dt>{k.split(/\s+/).map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{what}</dd></div>)}</dl>
        </section>
      ))}
    </div>
  )
}
