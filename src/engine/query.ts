import { fromIso, shortDate, toDay, TODAY, TODAY_WORK } from './dates.ts'
import { NOBODY, PRIORITIES, PRIORITY_NAMES, STATUSES, STATUS_NAMES, type Item } from './items.ts'

/*
  The filter is a line of text: `owner:maya,kofi is:late due<14d "inner tray"`.
  Words match the name, a minus in front means "not", and every part has to be true.
  `owner:ann` is anyone whose name starts with Ann, `owner=ann` is only Ann.
*/

export type Test = (item: Item) => boolean
export const isLate = (i: Item) => i.start !== null && i.status !== 'done' && i.start + i.len - 1 < TODAY_WORK
export const dueDay = (i: Item) => (i.start === null ? null : toDay(i.start + i.len - 1))

const IS: Record<string, Test> = { late: isLate, undated: (i) => i.start === null, milestone: (i) => i.milestone, unowned: (i) => i.owner === NOBODY }
const HAVE: Record<string, (i: Item) => string[]> = {
  status: (i) => [i.status, STATUS_NAMES[i.status]], owner: (i) => [i.owner], priority: (i) => [i.priority], team: (i) => [i.stream], stream: (i) => [i.stream],
}
const NUMBER: Record<string, (i: Item) => number | null> = { due: dueDay, start: (i) => (i.start === null ? null : toDay(i.start)), days: (i) => (i.start === null ? null : i.len) }

/** `7d`, `-3d`, `today` or `2027-01-31`, as a calendar day. */
function readDay(text: string): number | null {
  if (text === 'today') return TODAY
  if (text === 'tomorrow') return TODAY + 1
  const ahead = /^(-?\d{1,4})d$/.exec(text)
  if (ahead) return TODAY + Number(ahead[1])
  const day = /^\d{4}-\d\d-\d\d$/.test(text) ? fromIso(text) : NaN
  return Number.isNaN(day) ? null : day
}

const flat = (t: string) => t.toLowerCase().replace(/\s/g, '')
/** A filter for one name and nobody else. The short form, unless that would let others in or cut the name up. */
export const exactly = (field: string, name: string, names: readonly string[]) => {
  const f = flat(name)
  return `${field}${/[,"]/.test(f) || names.some((o) => o !== name && flat(o).startsWith(f)) ? '=' : ':'}${f}`
}
const words = (text: string) => text.toLowerCase().match(/-?"[^"]*"?|\S+/g) ?? []

/** `unknown` holds the parts that mean nothing, `problems` says why in words. */
export function parseFilter(text: string): { test: Test; unknown: string[]; problems: string[] } {
  const unknown: string[] = []
  const problems: string[] = []
  const tests: Test[] = []
  for (const raw of words(text)) {
    const not = raw.length > 1 && raw[0] === '-'
    const word = not ? raw.slice(1) : raw
    const [, field, op, value] = /^([a-z]+)(<=|>=|<|>|:|=)(.*)$/.exec(word) ?? []
    const wrong = (why: string) => { unknown.push(word); problems.push(why) }
    let test: Test | undefined
    if (!field) {
      const part = word.replaceAll('"', '')
      if (part) test = (i) => i.title.toLowerCase().includes(part)
    } else if (!(field in HAVE || field in NUMBER || field === 'is')) wrong(`“${field}” isn't something to filter by. Try status, owner, team, priority, due or is`)
    else if (!value) continue // still typing
    else if (field in NUMBER) {
      const want = field === 'days' ? (/^\d+$/.test(value) ? Number(value) : null) : readDay(value)
      if (want === null) wrong(field === 'days' ? `“${value}” isn't a number` : `“${value}” isn't a date. Try today, 7d or 2027-01-31`)
      else {
        const of = NUMBER[field]
        test = (i) => { const v = of(i); return v !== null && (op === '<' ? v < want : op === '>' ? v > want : op === '<=' ? v <= want : op === '>=' ? v >= want : v === want) }
      }
    } else if (op !== ':' && op !== '=') wrong(`Use ${field}: with a name after it`)
    else if (op === '=' && field !== 'is') { const have = HAVE[field]; test = (i) => have(i).some((h) => flat(h) === value) }
    else {
      const wanted = value.split(',').filter(Boolean)
      if (field === 'is') {
        const odd = wanted.find((w) => !Object.keys(IS).some((k) => k.startsWith(w)))
        if (odd) wrong(`“is:${odd}” isn't known. Try ${Object.keys(IS).join(', ')}`)
        else { const all = wanted.flatMap((w) => Object.keys(IS).filter((k) => k.startsWith(w))); test = (i) => all.some((k) => IS[k](i)) }
      } else { const have = HAVE[field]; test = (i) => have(i).some((h) => { const f = flat(h); return wanted.some((w) => f.startsWith(w)) }) }
    }
    if (test) { const t = test; tests.push(not ? (i) => !t(i) : t) }
  }
  return { test: (i) => tests.every((t) => t(i)), unknown, problems }
}

export type Suggestion = { id: string; label: string; hint: string; text: string }
/** Ways to finish the word being typed. `text` is the whole filter with that word completed. */
export function suggest(text: string, owners: readonly string[], streams: readonly string[]): Suggestion[] {
  const last = /(-?)(\S*)$/.exec(text)!
  const typed = last[2].toLowerCase()
  if (!typed || typed.includes('"')) return []
  const before = text.slice(0, last.index) + last[1]
  const all: [string, string][] = [
    ['is:late', 'Past its due date and not done'], ['is:undated', 'No dates yet'], ['is:unowned', 'Nobody is on it'], ['is:milestone', 'Milestones'],
    ['due<7d', 'Due within a week, or overdue'], ['due:today', 'Due today'], [`due>${new Date(TODAY * 86_400_000).toISOString().slice(0, 10)}`, `Due after ${shortDate(TODAY)}`],
    ['days>10', 'Longer than ten working days'],
    ...STATUSES.map((k): [string, string] => [`status:${flat(STATUS_NAMES[k])}`, STATUS_NAMES[k]]),
    ...PRIORITIES.map((k): [string, string] => [`priority:${k}`, `${PRIORITY_NAMES[k]} priority`]),
    ...owners.map((k): [string, string] => [exactly('owner', k, owners), k === NOBODY ? 'No owner' : `${k}’s items`]),
    ...streams.map((k): [string, string] => [exactly('team', k, streams), `${k} team`]),
  ]
  const fits = all.filter(([k]) => k !== typed && (k.startsWith(typed) || (typed.length > 1 && k.split(/[:<>=]/)[1].startsWith(typed))))
  return fits.slice(0, 8).map(([k, hint]) => ({ id: k, label: k, hint, text: `${before}${k} ` }))
}
