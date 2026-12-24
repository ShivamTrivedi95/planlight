import { fromIso, isoDate, toDay, toWork, toWorkBack } from './dates.ts'
import { NOBODY, PRIORITY_NAMES, STATUS_NAMES, type Item, type Priority, type Status } from './items.ts'
import { followers, sequence } from './schedule.ts'

/* In and out of spreadsheets. Files and pasted cells go through the same code. */

/** Text to cells. Commas, semicolons or tabs, whichever the first line uses most; quotes may hold any of them, and line breaks. */
export function parseTable(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const first = text.slice(0, (text.search(/[\r\n]/) + 1 || text.length + 1) - 1).replace(/"[^"]*"/g, '')
  const sep = ['\t', ';', ','].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a))
  const rows: string[][] = []
  let row: string[] = []
  let at = 0
  const endRow = () => { if (row.some((c) => c !== '')) rows.push(row); row = [] }
  while (at < text.length) {
    let cell = ''
    if (text[at] === '"') {
      at++
      for (;;) {
        const q = text.indexOf('"', at)
        if (q < 0) { cell += text.slice(at); at = text.length; break }
        cell += text.slice(at, q)
        at = q + 1
        if (text[at] !== '"') break
        cell += '"'
        at++
      }
    }
    const from = at
    while (at < text.length && text[at] !== sep && text[at] !== '\n' && text[at] !== '\r') at++
    row.push((cell + text.slice(from, at)).trim())
    if (text[at] === sep) { at++; if (at === text.length) row.push('') } else { endRow(); if (text[at] === '\r' && text[at + 1] === '\n') at++; at++ }
  }
  endRow()
  return rows
}

export const FIELDS = { title: 'Name', status: 'Status', priority: 'Priority', owner: 'Owner', stream: 'Team', start: 'Start', due: 'Due', len: 'Working days', milestone: 'Milestone', ref: 'Reference', deps: 'Waits for' }
export type FieldId = keyof typeof FIELDS
/** Which column of the file holds each field. */
export type Mapping = Partial<Record<FieldId, number>>

const ALSO: Record<FieldId, string[]> = {
  title: ['name', 'title', 'task', 'taskname', 'item', 'summary', 'subject', 'activity'], status: ['status', 'state', 'stage'], priority: ['priority', 'importance'],
  owner: ['owner', 'assignee', 'assignedto', 'responsible', 'person', 'resource', 'resourcenames'], stream: ['team', 'stream', 'department', 'group', 'category', 'project', 'area'],
  start: ['start', 'startdate', 'starts', 'begin', 'from'], due: ['due', 'duedate', 'end', 'enddate', 'finish', 'deadline', 'to'], len: ['workingdays', 'days', 'duration', 'length'],
  milestone: ['milestone'], ref: ['reference', 'ref', 'id', 'key', 'number', 'wbs'], deps: ['waitsfor', 'dependson', 'dependencies', 'predecessors', 'blockedby', 'after'],
}
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '')
export function guessMapping(headings: readonly string[]): Mapping {
  const have = headings.map(plain)
  const out: Mapping = {}
  for (const f of Object.keys(FIELDS) as FieldId[]) {
    const at = ALSO[f].map((n) => have.indexOf(n)).find((n) => n >= 0)
    if (at !== undefined) out[f] = at
  }
  return out
}

export type DateOrder = 'dmy' | 'mdy'
/** 03/04/2027 can be read two ways. Another date in the file often settles it; if none does, someone has to say. */
export function dateOrder(cells: Iterable<string>): DateOrder | null {
  for (const c of cells) {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(c)
    if (m && Number(m[1]) > 12) return 'dmy'
    if (m && Number(m[2]) > 12) return 'mdy'
  }
  return null
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** A calendar day, or null if it can't be read. */
export function readDate(text: string, order: DateOrder): number | null {
  let y: number, m: number, d: number
  let p = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(text)
  if (p) [y, m, d] = [+p[1], +p[2], +p[3]]
  else if ((p = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?: .*)?$/.exec(text))) [y, m, d] = [+p[3], +p[order === 'dmy' ? 2 : 1], +p[order === 'dmy' ? 1 : 2]]
  else if ((p = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?,?[ -](\d{4}|\d{2})$/i.exec(text))) [y, m, d] = [+p[3], MONTHS.indexOf(p[2].toLowerCase()) + 1, +p[1]]
  else if ((p = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i.exec(text))) [y, m, d] = [+p[3], MONTHS.indexOf(p[1].toLowerCase()) + 1, +p[2]]
  else return null
  if (y < 100) y += 2000
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const day = fromIso(iso)
  // 31 February would quietly become 3 March.
  return Number.isNaN(day) || isoDate(day) !== iso ? null : day
}

const STATUS: Record<string, Status> = {
  todo: 'todo', open: 'todo', new: 'todo', notstarted: 'todo', backlog: 'todo', planned: 'todo', pending: 'todo',
  doing: 'doing', inprogress: 'doing', started: 'doing', active: 'doing', wip: 'doing',
  review: 'review', inreview: 'review', testing: 'review',
  done: 'done', complete: 'done', completed: 'done', closed: 'done', finished: 'done', resolved: 'done',
}
const PRIORITY: Record<string, Priority> = { urgent: 'urgent', critical: 'urgent', highest: 'urgent', high: 'high', medium: 'medium', normal: 'medium', low: 'low', lowest: 'low' }

export type Problem = { what: string; rows: number[] }
/**
 * Rows to items. Anything that can't be read gets a sensible value and is reported with its row number, never dropped in silence.
 * `rows` leaves the headings out; `firstRow` is the line number of the first one in the file.
 */
export function toItems(rows: readonly string[][], map: Mapping, order: DateOrder, { id = 1, place = 0, firstRow = 2 } = {}): { items: Item[]; problems: Problem[] } {
  const found = new Map<string, number[]>()
  const note = (what: string, row: number) => { const had = found.get(what); if (had) had.push(row); else found.set(what, [row]) }
  const items: Item[] = []
  const refs = new Map<string, number>()
  const waits: [Item, string, number][] = []
  rows.forEach((cells, n) => {
    const row = n + firstRow
    const at = (f: FieldId) => { const c = map[f] === undefined ? '' : (cells[map[f]] ?? ''); return /^'[=+\-@]/.test(c) ? c.slice(1) : c }
    const title = at('title').replace(/\s+/g, ' ')
    if (!title) return note('has no name and was left out', row)
    const date = (f: 'start' | 'due') => {
      const text = at(f)
      if (!text) return null
      const day = readDate(text, order)
      if (day === null) note(`has a ${f} date that can't be read`, row)
      return day
    }
    let [from, to] = [date('start'), date('due')]
    if (from !== null && to !== null && to < from) { note('is due before it starts, so the start was kept', row); to = null }
    let len = Math.max(1, Math.round(parseFloat(at('len').replace(',', '.'))) || 1)
    let start = from === null ? null : toWork(from)
    if (to !== null) {
      const last = toWorkBack(to)
      if (start === null) start = last - len + 1
      else len = Math.max(1, last - start + 1)
    }
    const status = STATUS[plain(at('status'))]
    if (!status && at('status')) note('has a status that isn’t known, and is now To do', row)
    const priority = PRIORITY[plain(at('priority'))]
    if (!priority && at('priority')) note('has a priority that isn’t known, and is now Medium', row)
    const milestone = /^(yes|true|1|x|y)$/i.test(at('milestone'))
    const item: Item = { id: id + items.length, title, stream: at('stream') || 'No team', status: status ?? 'todo', owner: at('owner') || NOBODY, priority: priority ?? 'medium', start, len: milestone ? 1 : len, milestone, deps: [], order: place + items.length }
    if (at('ref')) refs.set(at('ref').toLowerCase(), item.id)
    if (at('deps')) waits.push([item, at('deps'), row])
    items.push(item)
  })
  for (const [item, text, row] of waits)
    for (const ref of text.split(/[,;]+/).map((t) => t.trim().toLowerCase()).filter(Boolean)) {
      const d = refs.get(ref)
      if (d === undefined || d === item.id) note('waits for something that isn’t in the file', row)
      else if (!item.deps.includes(d)) item.deps.push(d)
    }
  // Two items waiting for each other could never start.
  const all = new Map(items.map((i) => [i.id, i]))
  const fine = new Set(sequence(all, followers(all)))
  if (fine.size < items.length) {
    const loop = waits.filter(([i]) => !fine.has(i.id))
    for (const [i, , row] of loop) { i.deps = i.deps.filter((d) => fine.has(d)); note('is part of a loop of items waiting for each other, so those links were dropped', row) }
  }
  return { items, problems: [...found].map(([what, rows]) => ({ what, rows })) }
}

/** A cell starting with = or @ would run as a formula when the file is opened, so it gets a quote mark in front. */
const safe = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t)
export function writeTable(items: readonly Item[], sep: ',' | '\t' = ','): string {
  const day = (work: number) => isoDate(toDay(work))
  const cell = (t: string) => { const s = safe(t); return /["\r\n]/.test(s) || s.includes(sep) ? `"${s.replaceAll('"', '""')}"` : s }
  const rows = items.map((i) => [
    `LA-${i.id}`, i.title, STATUS_NAMES[i.status], PRIORITY_NAMES[i.priority], i.owner === NOBODY ? '' : i.owner, i.stream,
    i.start === null ? '' : day(i.start), i.start === null ? '' : day(i.start + i.len - 1), String(i.len), i.milestone ? 'Yes' : '', i.deps.map((d) => `LA-${d}`).join('; '),
  ])
  const head = (['ref', 'title', 'status', 'priority', 'owner', 'stream', 'start', 'due', 'len', 'milestone', 'deps'] as const).map((f) => FIELDS[f])
  return [head, ...rows].map((r) => r.map(cell).join(sep)).join('\r\n')
}
