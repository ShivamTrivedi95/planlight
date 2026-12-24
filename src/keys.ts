import { ganttTools } from './Gantt.tsx'
import { itemEl } from './motion.ts'
import { closeItem, extendTo, focusItem, get, inOrder, openMenu, redo, regroup, reorder, set, setSpans, switchView, targets, toggleSelect, undo, type Field } from './store.ts'

/*
  The keyboard. Tab goes to the items as one stop, arrows move between them, Tab again goes into the item's own buttons.
  Alt with an arrow moves the item itself, the same way as in Daymark. Letters can be switched off in the options.
*/

export const KEYS: [string, string[][]][] = [
  ['Move around', [['1 2 3', 'List, board, Gantt'], ['↑ ↓ ← →', 'Between items'], ['Home End', 'First and last item'], ['Tab', 'Into the item’s buttons'], ['Enter', 'Open the item'], ['Esc', 'Close, then clear']]],
  ['Change the item', [['S  P  O', 'Status, priority, owner'], ['Alt ↑ ↓', 'Up or down in its group'], ['Alt ← →', 'Next column, or a day in the Gantt'], ['Alt Shift ← →', 'Shorter or longer in the Gantt'], ['Z', 'Undo'], ['Shift Z', 'Redo']]],
  ['Select', [['Space', 'Select the item'], ['Shift ↑ ↓', 'Select as you go'], ['Ctrl A', 'Select everything shown']]],
  ['Find and look', [['/', 'Filter'], ['+  −', 'Zoom the Gantt'], ['T', 'Today in the Gantt'], ['F6', 'To the latest message, and back'], ['?', 'This list']]],
]

function neighbour(id: number, dx: number, dy: number): number | null {
  if (get().view !== 'board') {
    const order = inOrder()
    return (dy && order[order.findIndex((i) => i.id === id) + dy]?.id) || null
  }
  const el = itemEl(id)!
  const of = (e?: Element | null) => (e ? Number(e.getAttribute('data-item')) : null)
  if (dy) return of((dy > 0 ? el.parentElement!.nextElementSibling : el.parentElement!.previousElementSibling)?.querySelector('[data-item]'))
  let col: Element | null = el.closest('[data-col]')
  const y = el.getBoundingClientRect().top
  while ((col = (dx > 0 ? col?.nextElementSibling : col?.previousElementSibling) ?? null)) {
    const cards = [...col.querySelectorAll('[data-item]')]
    const gap = (c: Element) => Math.abs(c.getBoundingClientRect().top - y)
    if (cards.length) return of(cards.reduce((a, b) => (gap(b) < gap(a) ? b : a)))
  }
  return null
}

const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

/** Returns true when the key was used. */
function press(e: KeyboardEvent): boolean {
  const s = get()
  const el = e.target as HTMLElement
  const ctrl = e.ctrlKey || e.metaKey
  if (ctrl && e.key.toLowerCase() === 'z') return (e.shiftKey ? redo() : undo()), true
  if (e.key === 'Escape') {
    if (s.open) return closeItem(), true
    if (s.selected.size) return set({ selected: new Set() }), true
    return false
  }

  const onItem = !!el.closest('[data-item]')
  const loose = el === document.body
  const at = s.focus !== null && inOrder().some((i) => i.id === s.focus) ? s.focus : null

  if (onItem || loose) {
    const arrow = ARROWS[e.key]
    const order = inOrder()
    if (!order.length) return false
    if (at === null && (arrow || e.key === 'Enter')) return focusItem(order[0].id, s.open, true), true
    if (at !== null) {
      const item = s.items.get(at)!
      if (arrow && e.altKey) {
        const [dx, dy] = arrow
        if (dy) reorder(at, dy)
        else if (s.view === 'board') regroup(at, dx)
        else if (s.view === 'gantt' && item.start !== null) {
          const len = Math.max(1, item.len + dx)
          setSpans(new Map([[at, e.shiftKey ? { start: item.start, len: item.milestone ? 1 : len } : { start: item.start + dx, len: item.len }]]))
        }
        return true
      }
      if (arrow && !ctrl) {
        const next = neighbour(at, ...arrow)
        if (next !== null) e.shiftKey ? extendTo(next) : focusItem(next, s.open, true)
        return next !== null || onItem
      }
      if (e.key === 'Home' || e.key === 'End') return focusItem(order.at(e.key === 'Home' ? 0 : -1)!.id, s.open, true), true
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        const n = order.indexOf(item) + (e.key === 'PageUp' ? -10 : 10)
        return focusItem(order[Math.max(0, Math.min(order.length - 1, n))].id, s.open, true), true
      }
      const itself = el.matches('[data-item]') || loose
      if (itself && e.key === 'Enter') return set({ open: 'key' }), true
      if (itself && e.key === ' ') return toggleSelect(at), true
    }
    if (ctrl && e.key.toLowerCase() === 'a') return set({ selected: new Set(order.map((i) => i.id)) }), true
  }

  if (ctrl || e.altKey || !s.letters) return false
  const k = e.key.toLowerCase()
  const field = ({ s: 'status', p: 'priority', o: 'owner' } as Record<string, Field>)[k]
  if (field) {
    if (at === null) return false
    const item = itemEl(at)
    const anchor = item?.querySelector(`[data-pick=${field}]`) ?? item?.querySelector('[data-name]')
    return anchor ? (openMenu(field, targets(at), anchor), true) : false
  }
  const act: Record<string, () => void> = {
    1: () => switchView('list'), 2: () => switchView('board'), 3: () => switchView('gantt'),
    z: () => (e.shiftKey ? redo() : undo()), '/': () => document.getElementById('filter')?.focus(), '?': () => set({ guide: true }),
    j: () => at !== null && focusItem(neighbour(at, 0, 1) ?? at, s.open, true), k: () => at !== null && focusItem(neighbour(at, 0, -1) ?? at, s.open, true),
    x: () => at !== null && toggleSelect(at),
    ...(s.view === 'gantt' && { '+': () => ganttTools.zoom(1.4), '=': () => ganttTools.zoom(1.4), '-': () => ganttTools.zoom(1 / 1.4), t: () => ganttTools.today() }),
  }
  return act[k] ? (act[k](), true) : false
}

export function onKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  if (e.key === 'F6' && !el.closest('[role=dialog], [role=menu]')) {
    // There and back: the latest message, then the item you were on.
    const message = document.querySelector<HTMLElement>('.toast button')
    if (message && !el.closest('.toasts')) message.focus()
    else document.querySelector<HTMLElement>('#stage [data-item][tabindex="0"]')?.focus()
    return e.preventDefault()
  }
  if (e.defaultPrevented) return
  // Menus, dialogs and fields have their own keys. React Aria looks after those.
  if (el.closest('input:not([type=checkbox]), textarea, [role=spinbutton], [role=menu], [role=listbox], [role=dialog]')) {
    if (e.key === 'Escape' && el.id === 'filter' && !get().filter) el.blur()
    if (e.key === 'Escape' && el.closest('.panel') && !el.closest('[role=dialog]')) { el.blur(); closeItem() }
    return
  }
  if (document.querySelector('[role=menu], [role=dialog]')) return
  if (press(e)) e.preventDefault()
}
