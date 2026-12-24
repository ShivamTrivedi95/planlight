import { STATUS_NAMES, type Item } from './data.ts'
import { TODAY_WORK } from './dates.ts'

export type Test = (item: Item) => boolean
export const isLate = (i: Item) => i.start !== null && i.status !== 'done' && i.start + i.len - 1 < TODAY_WORK

/** `owner:maya,kofi is:late hinge`. Words match the title; a minus in front means "not". */
export function parseFilter(text: string): { test: Test; unknown: string[] } {
  const unknown: string[] = []
  const tests: Test[] = []
  for (const raw of text.toLowerCase().split(/\s+/).filter(Boolean)) {
    const not = raw.length > 1 && raw[0] === '-'
    const word = not ? raw.slice(1) : raw
    const [, field, value] = /^([a-z]+):(.*)$/.exec(word) ?? []
    let test: Test | undefined
    if (!field) test = (i) => i.title.toLowerCase().includes(word)
    else if (!value) continue // still typing
    else {
      const wanted = value.split(',').filter(Boolean)
      const any = (...have: string[]) => wanted.some((w) => have.some((h) => h.toLowerCase().replaceAll(' ', '').startsWith(w)))
      if (field === 'status') test = (i) => any(i.status, STATUS_NAMES[i.status])
      else if (field === 'owner') test = (i) => any(i.owner)
      else if (field === 'priority') test = (i) => any(i.priority)
      else if (field === 'stream') test = (i) => any(i.stream)
      else if (field === 'is')
        test = (i) => wanted.some((w) => (w === 'late' && isLate(i)) || (w === 'undated' && i.start === null) || (w === 'milestone' && i.milestone))
    }
    if (!test) unknown.push(word)
    else tests.push(not ? (i) => !test(i) : test)
  }
  return { test: (i) => tests.every((t) => t(i)), unknown }
}
