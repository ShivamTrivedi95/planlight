import { useMemo, useState, type ReactNode } from 'react'
import { Autocomplete, Collection, Dialog, Header, Input, Menu, MenuItem, MenuSection, Modal, ModalOverlay, TextField } from 'react-aria-components'
import { SORT_NAMES, type GroupBy, type SortBy } from './engine/arrange.ts'
import { demoPlan, largePlan } from './engine/demo.ts'
import { exportShown } from './files.ts'
import { Chain, Delete, Funnel, Grouped, Help, History, Lamp, Late, Letters, Load, Moon, Plus, Redo, Save, Search, Side, Sorted, Stack, StatusIcon, Sun, Undo, VIEW_ICONS } from './icons.tsx'
import { itemEl } from './motion.ts'
import { setTheme } from './theme.ts'
import { addItem, arrange, get, goTo, openPlan, prefer, redo, removeItems, set, setFilter, sortBy, switchView, targets, toggleSidebar, undo, type State } from './store.ts'

type Command = { id: string; name: string; keys?: string; icon: ReactNode; also?: string; run: () => void }
type Section = { id: string; name: string; list: Command[] }

function commands(s: State): Section[] {
  const [L, B, G] = [VIEW_ICONS.list, VIEW_ICONS.board, VIEW_ICONS.gantt]
  const on = s.focus === null ? undefined : s.items.get(s.focus)
  const group = (g: GroupBy, name: string): Command => ({ id: `group-${g}`, name: `Group by ${name}`, icon: <Grouped />, run: () => arrange({ group: g }) })
  const filter = (f: string, name: string, icon: ReactNode): Command => ({ id: `filter-${f}`, name, icon, also: 'filter', run: () => setFilter(f) })
  return [
    { id: 'do', name: 'Do', list: [
      { id: 'new', name: 'New item', keys: 'N', icon: <Plus />, also: 'add create', run: addItem },
      ...(on ? [{ id: 'delete', name: s.selected.has(on.id) && s.selected.size > 1 ? `Delete ${s.selected.size} items` : `Delete “${on.title}”`, keys: 'Delete', icon: <Delete />, also: 'remove', run: () => removeItems(targets(on.id)) }] : []),
      ...(s.past.length ? [{ id: 'undo', name: `Undo ${s.past.at(-1)!.label}`, keys: 'Z', icon: <Undo />, run: undo }] : []),
      ...(s.future.length ? [{ id: 'redo', name: `Redo ${s.future.at(-1)!.label}`, keys: 'Shift Z', icon: <Redo />, run: redo }] : []),
    ] },
    { id: 'look', name: 'Look', list: [
      { id: 'list', name: 'Show as a list', keys: '1', icon: <L />, also: 'view table', run: () => switchView('list') },
      { id: 'board', name: 'Show as a board', keys: '2', icon: <B />, also: 'view kanban', run: () => switchView('board') },
      { id: 'gantt', name: 'Show as a Gantt chart', keys: '3', icon: <G />, also: 'view timeline', run: () => switchView('gantt') },
      { id: 'chain', name: 'Show what decides the end date', icon: <Chain />, also: 'critical path gantt', run: () => { set({ critical: true }); switchView('gantt') } },
      filter('is:late', 'Only what is late', <Late />), filter('is:unowned', 'Only what nobody is on', <Funnel />), filter('due<7d -status:done', 'Only what is due within a week', <Funnel />),
      ...(s.filter ? [filter('', 'Clear the filter', <Funnel />)] : []),
      group('status', 'status'), group('stream', 'team'), group('owner', 'owner'),
      ...(Object.keys(SORT_NAMES) as SortBy[]).map((k): Command => ({ id: `sort-${k}`, name: `Sort by ${k === 'manual' ? 'hand' : SORT_NAMES[k].toLowerCase()}`, icon: <Sorted />, run: () => sortBy(k) })),
    ] },
    { id: 'plan', name: 'Plan', list: [
      { id: 'import', name: 'Import a spreadsheet', icon: <Load />, also: 'csv file open', run: () => set({ dialog: 'import' }) },
      { id: 'export', name: 'Save what’s shown as CSV', icon: <Save />, also: 'export download spreadsheet', run: exportShown },
      { id: 'demo', name: 'Open the lamp launch', icon: <Lamp />, also: 'demo reset', run: () => openPlan(demoPlan()) },
      { id: 'large', name: 'Open 50,000 items', icon: <Stack />, also: 'test large speed', run: () => openPlan(largePlan()) },
    ] },
    { id: 'app', name: 'App', list: [
      { id: 'sidebar', name: 'Show or hide the sidebar', keys: '[', icon: <Side />, also: 'navigation menu', run: toggleSidebar },
      { id: 'light', name: 'Light theme', icon: <Sun />, run: () => setTheme('light') },
      { id: 'dark', name: 'Dark theme', icon: <Moon />, run: () => setTheme('dark') },
      { id: 'system', name: 'Theme of this device', icon: <Moon />, run: () => setTheme('system') },
      { id: 'letters', name: s.letters ? 'Switch off single-letter shortcuts' : 'Switch on single-letter shortcuts', icon: <Letters />, run: () => prefer({ letters: !get().letters }) },
      { id: 'versions', name: 'Version history', icon: <History />, also: 'what is new changes changelog release', run: () => set({ dialog: 'versions' }) },
      { id: 'help', name: 'Shortcuts', keys: '?', icon: <Help />, also: 'keyboard help', run: () => set({ guide: true }) },
    ] },
  ]
}

export function Commands({ s }: { s: State }) {
  const open = s.dialog === 'commands'
  return (
    <ModalOverlay className="scrim quick" isDismissable isOpen={open} onOpenChange={(o) => !o && set({ dialog: null })}>
      <Modal className="window commands"><Dialog aria-label="Commands">{open && <Palette s={s} />}</Dialog></Modal>
    </ModalOverlay>
  )
}

function Palette({ s }: { s: State }) {
  const [text, setText] = useState('')
  const all = useMemo(() => commands(s), [s])
  const sections = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    const out = all.map((x) => ({ ...x, list: x.list.filter((c) => { const t = `${c.name} ${c.also ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)) }) }))
    if (words.length) {
      const ref = /^(?:la-)?(\d+)$/.exec(words[0])?.[1]
      const list: Command[] = []
      const add = (id: number, title: string) => list.push({ id: `item-${id}`, name: title, keys: `LA-${id}`, icon: <StatusIcon status={s.items.get(id)!.status} />, run: () => { goTo(id); itemEl(id)?.focus({ preventScroll: true }) } })
      if (ref && s.items.has(+ref)) add(+ref, s.items.get(+ref)!.title)
      if (text.trim().length > 1) for (const i of s.items.values()) { if (list.length >= 8) break; const t = i.title.toLowerCase(); if (words.every((w) => t.includes(w))) add(i.id, i.title) }
      out.push({ id: 'items', name: 'Items', list })
    }
    return out.filter((x) => x.list.length)
  }, [text, all, s.items])
  const run = (id: string) => {
    const c = sections.flatMap((x) => x.list).find((c) => c.id === id)
    set({ dialog: null })
    // The menu hands focus back to where you were in the next frames. The command goes after that.
    setTimeout(() => c?.run(), 60)
  }
  return (
    <Autocomplete inputValue={text} onInputChange={setText}>
      <TextField aria-label="Type a command, or the name of an item" autoFocus><Search aria-hidden /><Input placeholder="Type a command, or the name of an item" /></TextField>
      <Menu className="react-aria-Menu results" aria-label="Commands" items={sections} onAction={(k) => run(String(k))} renderEmptyState={() => <p className="none">Nothing called “{text}”</p>}>
        {(x) => (
          <MenuSection id={x.id}>
            <Header>{x.name}</Header>
            <Collection items={x.list}>{(c) => <MenuItem id={c.id} textValue={c.name}>{c.icon}<span>{c.name}</span>{c.keys && <span className="keys">{c.keys.split(' ').map((k) => <kbd key={k}>{k}</kbd>)}</span>}</MenuItem>}</Collection>
          </MenuSection>
        )}
      </Menu>
    </Autocomplete>
  )
}
