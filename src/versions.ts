/* What changed in each version, newest first. The first one is the version you're using; a test keeps package.json in step. */

export type Change = { kind: 'New' | 'Better' | 'Removed'; what: string }
export type Version = { number: string; date: string; name: string; changes: Change[] }

export const VERSIONS: Version[] = [
  { number: '0.5.0', date: '2026-12-24', name: 'A home for your plan', changes: [
    { kind: 'New', what: 'A sidebar with late work, what’s due within a week, every team and every person. Each number is exactly what you’ll see there.' },
    { kind: 'New', what: 'An item added inside a team or a person’s place belongs to them.' },
    { kind: 'New', what: 'This version history.' },
    { kind: 'Better', what: 'The sidebar opens and closes with a soft spring, and the work beside it moves along.' },
    { kind: 'Better', what: 'A new name, Steadline. It used to be Planlight.' },
    { kind: 'Removed', what: 'The slow motion switch. It was only there for testing.' },
  ] },
  { number: '0.4.0', date: '2026-12-24', name: 'The full list', changes: [
    { kind: 'New', what: 'Add, rename and delete items in the list, all with undo.' },
    { kind: 'New', what: 'Move columns, sort by several at once, and see what each group adds up to.' },
    { kind: 'New', what: 'The filter suggests as you type and explains mistakes.' },
    { kind: 'New', what: 'Ctrl K finds any command or item.' },
    { kind: 'New', what: 'Open a CSV, paste rows from a spreadsheet, copy them back or save a CSV.' },
    { kind: 'Better', what: 'Smooth with 50,000 items.' },
    { kind: 'Removed', what: 'Coloured strips along the edges of columns, rows and bars.' },
  ] },
  { number: '0.3.0', date: '2026-12-24', name: 'Made for work', changes: [
    { kind: 'Better', what: 'A calmer look for people who spend all day in it, in light and dark.' },
    { kind: 'Better', what: 'Every status and priority has its own colour, with an icon and a word. Red is kept for late.' },
    { kind: 'Better', what: 'When the view changes, only the item you’re on moves.' },
    { kind: 'Better', what: 'Dependency arrows run behind the bars, with a clear difference between waiting and holding up.' },
    { kind: 'Removed', what: 'The glow around the selected item.' },
  ] },
  { number: '0.2.0', date: '2026-12-24', name: 'For every hand and screen', changes: [
    { kind: 'New', what: 'Everything the mouse can do, the keyboard can do too.' },
    { kind: 'New', what: 'Hold and drag on touch screens.' },
    { kind: 'New', what: 'Layouts for phones, tablets, folding screens and up to 4K.' },
  ] },
  { number: '0.1.0', date: '2026-12-24', name: 'One plan, three views', changes: [
    { kind: 'New', what: 'The same plan as a list, a board and a Gantt chart. Your place, filter and undo survive every change of view.' },
    { kind: 'New', what: 'Drag a bar and see what it delays before you let go.' },
  ] },
]
export const VERSION = VERSIONS[0].number
