import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, Dialog, Modal, ModalOverlay, Toolbar } from 'react-aria-components'
import { Board } from './Board.tsx'
import { Choose, Drop, Filter, IconButton, Messages, PickMenu, Toggle, useTheme, Views, type Theme } from './controls.tsx'
import { Gantt } from './Gantt.tsx'
import { shortDate, toDay, TODAY } from './dates.ts'
import { Close, Flag, Help, Late, Options, Redo, Undo } from './icons.tsx'
import { KEYS, onKey } from './keys.ts'
import { List } from './List.tsx'
import { reveal, settings } from './motion.ts'
import { Overview, Panel } from './Panel.tsx'
import { useScreen } from './screen.ts'
import { arrange, closeItem, get, goTo, launch, lateCount, openMenu, redo, set, setFilter, shown, undo, useStore, warm, type GroupBy, type SortBy, type State } from './store.ts'

const GROUPS: Record<GroupBy, string> = { status: 'Status', stream: 'Team', owner: 'Owner' }
const SORTS: Record<SortBy, string> = { manual: 'By hand', date: 'Due date', priority: 'Priority', title: 'Title' }

/** First and last day of the plan, so every time strip is drawn to the same scale. */
function planned(s: State) {
  let from = Infinity
  let to = -Infinity
  for (const i of s.items.values()) if (i.start !== null) { from = Math.min(from, i.start); to = Math.max(to, i.start + i.len - 1) }
  return { '--plan-from': toDay(from), '--plan-days': toDay(to) + 1 - toDay(from), '--today': TODAY + 0.5 } as CSSProperties
}

export function App() {
  const s = useStore()
  const { layout, fold } = useScreen()
  const { count } = shown(s)
  const [theme, setTheme] = useTheme()

  useEffect(() => {
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  useLayoutEffect(warm)
  // Folding, unfolding and turning the device keep your place too.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const id = requestAnimationFrame(() => { const { focus } = get(); if (focus !== null) reveal(focus) })
    return () => cancelAnimationFrame(id)
  }, [layout, fold])
  useEffect(() => {
    addEventListener('scroll', warm, true)
    addEventListener('resize', warm)
    return () => { removeEventListener('scroll', warm, true); removeEventListener('resize', warm) }
  }, [])

  const picked = [...s.selected]
  const late = lateCount(s)
  const end = launch(s)
  const open = s.open !== false && s.focus !== null
  const arranging = (
    <>
      <Choose label="Group" value={s.group} options={GROUPS} onChange={(group) => arrange({ group })} />
      <Choose label="Sort" value={s.sort} options={SORTS} onChange={(sort) => arrange({ sort })} />
    </>
  )

  return (
    <>
      <div className="app" style={planned(s)}>
        <button className="skip" onClick={() => document.querySelector<HTMLElement>('#stage [data-item][tabindex="0"]')?.focus()}>Skip to the items</button>
        <header className="top">
          <div className="who">
            <h1>Lamp launch</h1>
            <Button className="fact" onPress={() => goTo(end.id)}><Flag weight="fill" aria-hidden /><span className="sr">Launch day: </span>{end.start === null ? 'No date' : shortDate(toDay(end.start))}</Button>
            {late > 0 && <Button className="fact late" onPress={() => setFilter('is:late')}><Late weight="fill" aria-hidden />{late} late</Button>}
          </div>
          {layout !== 'phone' && <Views view={s.view} />}
          <Filter s={s} />
          <div className="end">
            {layout === 'desktop' && arranging}
            <IconButton label="Undo" keys="Z" isDisabled={!s.past.length} onPress={undo}><Undo weight="bold" aria-hidden /></IconButton>
            <IconButton label="Redo" keys="Shift Z" isDisabled={!s.future.length} onPress={redo}><Redo weight="bold" aria-hidden /></IconButton>
            <Drop label="Options" icon={<Options weight="bold" aria-hidden />}>
              <div className="options">
                {layout !== 'desktop' && arranging}
                <Choose<Theme> label="Theme" value={theme} options={{ system: 'Same as device', light: 'Light', dark: 'Dark' }} onChange={setTheme} />
                <Toggle isSelected={s.letters} onChange={(letters) => set({ letters })}>Single-letter shortcuts</Toggle>
                <Movement />
              </div>
            </Drop>
            <Drop label="What to test, and shortcuts" keys="?" icon={<Help weight="bold" aria-hidden />} isOpen={s.guide} onOpenChange={(guide) => set({ guide })}><Guide /></Drop>
          </div>
        </header>
        <main>
          <div id="stage">
            {!count ? <div className="empty"><p>Nothing matches “{s.filter}”.</p><Button className="soft" onPress={() => setFilter('')}>Clear the filter</Button></div>
              : s.view === 'list' ? <List s={s} /> : s.view === 'board' ? <Board s={s} /> : <Gantt s={s} />}
          </div>
          {open && !fold && layout === 'desktop' && <aside className="side" aria-label="Item"><Panel s={s} /></aside>}
        {picked.length > 0 && (
          <Toolbar className="bulk" aria-label="Selected items">
            <b>{picked.length} selected</b>
            {(['status', 'priority', 'owner'] as const).map((f) => <Button key={f} onPress={(e) => openMenu(f, picked, e.target)}>{f[0].toUpperCase() + f.slice(1)}</Button>)}
            <Button aria-label="Clear selection" onPress={() => set({ selected: new Set() })}><Close weight="bold" aria-hidden /></Button>
          </Toolbar>
        )}
        </main>
        {layout === 'phone' && <nav aria-label="Views"><Views view={s.view} /></nav>}
        <Messages />
      </div>
      {fold && <aside className="second" aria-label={open ? 'Item' : 'Overview'}>{open ? <Panel s={s} /> : <Overview s={s} />}</aside>}
      {!fold && layout !== 'desktop' && (
        <ModalOverlay className="scrim" isDismissable isOpen={open} onOpenChange={(o) => !o && closeItem()}>
          <Modal className="sheet"><Dialog aria-label="Item">{open && <Panel s={s} />}</Dialog></Modal>
        </ModalOverlay>
      )}
      <PickMenu s={s} />
    </>
  )
}

function Movement() {
  const [travel, setTravel] = useState(settings.travel)
  const [slow, setSlow] = useState(settings.slow)
  return (
    <>
      <Toggle isSelected={travel} onChange={(v) => setTravel((settings.travel = v))}>Items move between views</Toggle>
      <Toggle isSelected={slow} onChange={(v) => setSlow((settings.slow = v))}>Slow motion</Toggle>
    </>
  )
}

function Guide() {
  return (
    <div className="guide">
      <h2>What to test</h2>
      <ol>
        <li>Open an item, then change view a few times. Can you follow it?</li>
        <li>Press “late” at the top and find the diffusers. In the Gantt, move that bar two weeks later and watch launch day.</li>
        <li>Go to the board and undo. Could you tell what came back?</li>
        <li>Put the mouse away and do all of that again.</li>
        <li>Turn movement off in the options. Is it harder to keep your place?</li>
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
