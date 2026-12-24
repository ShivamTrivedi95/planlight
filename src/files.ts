import { dateOrder, guessMapping, parseTable, toItems, writeTable, type Mapping } from './engine/csv.ts'
import type { Item } from './engine/items.ts'
import { addItems, get, inOrder, many, nextFree, say } from './store.ts'

/* Spreadsheets in and out: files, and copy and paste. */

export type Sheet = { name: string; head: string[]; rows: string[][]; map: Mapping }
const MOST = 100_000

export async function readFile(file: File): Promise<Sheet | string> {
  if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) return 'That is a spreadsheet file. Save it as CSV first, then choose the CSV.'
  if (file.size > 60_000_000) return 'That file is larger than 60 MB, which is more than this can open.'
  const [head, ...rows] = parseTable(await file.text())
  if (!head || !rows.length) return 'There are no rows under the headings in that file.'
  if (rows.length > MOST) return `That file has ${rows.length.toLocaleString('en-GB')} rows. The most this can open is ${MOST.toLocaleString('en-GB')}.`
  return { name: file.name.replace(/\.[^.]+$/, ''), head, rows, map: guessMapping(head) }
}

export function exportShown() {
  const items = inOrder()
  const url = URL.createObjectURL(new Blob(['\ufeff', writeTable(items)], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: `${get().name}.csv` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  say(`Saved ${many(items.length)} as a CSV file`)
}

/** Copying and pasting belongs to the items unless you're in a field, a dialog, or have marked some text. */
const mine = () => {
  const el = document.activeElement
  return (el === document.body || !!el?.closest('[data-item]')) && !el?.closest('input:not([type=checkbox]), textarea') && !document.querySelector('[role=dialog], [role=menu]') && !getSelection()?.toString()
}

export function onCopy(e: ClipboardEvent) {
  if (!mine()) return
  const s = get()
  const items = s.selected.size ? inOrder().filter((i) => s.selected.has(i.id)) : s.focus === null ? [] : [s.items.get(s.focus)!]
  if (!items.length) return
  e.preventDefault()
  e.clipboardData!.setData('text/plain', writeTable(items, '\t'))
  say(`Copied ${many(items.length)}`)
}

export function onPaste(e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text/plain')
  if (!text?.trim() || !mine()) return
  e.preventDefault()
  const rows = parseTable(text)
  const map = guessMapping(rows[0])
  // Headings we know, or else the first column is the names.
  const headed = map.title !== undefined
  const body = headed ? rows.slice(1) : rows
  if (body.length > MOST) return say(`That's ${body.length.toLocaleString('en-GB')} rows, too many to paste`)
  const use = headed ? map : { title: 0 }
  const dates = body.flatMap((r) => [r[use.start ?? -1] ?? '', r[use.due ?? -1] ?? ''])
  const { items } = toItems(body, use, dateOrder(dates) ?? 'dmy', nextFree())
  if (!items.length) return say('There was nothing to paste as items')
  addItems(items as Item[], `paste ${many(items.length)}`)
}
