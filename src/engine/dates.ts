/*
  Two ways to count days. A calendar day is days since 1 Jan 1970. A working day skips weekends.
  Items store working days, so "five days of work" stays five days wherever you drag it.
*/

/** Calendar day to working day. Saturday and Sunday become the Monday after. */
export function toWork(day: number): number {
  const d = day + 3 // 1 Jan 1970 was a Thursday, so this counts from a Monday
  const week = Math.floor(d / 7)
  return week * 5 + Math.min(d - week * 7, 5)
}

/** Working day to calendar day. */
export function toDay(work: number): number {
  const week = Math.floor(work / 5)
  return week * 7 + (work - week * 5) - 3
}

/** The last working day on or before a calendar day. */
export const toWorkBack = (day: number) => toWork(day + 1) - 1

export const TODAY = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
export const TODAY_WORK = toWork(TODAY)

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  return (day: number) => f.format(day * 86_400_000)
}
export const shortDate = format({ day: 'numeric', month: 'short' })
export const monthName = format({ month: 'long', year: 'numeric' })
export const dayNumber = format({ day: 'numeric' })
export const isoDate = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10)
export const fromIso = (iso: string) => Math.round(Date.parse(iso) / 86_400_000)

export function range(start: number, len: number) {
  const a = shortDate(toDay(start))
  const b = shortDate(toDay(start + len - 1))
  if (a === b) return a
  const [d, m] = a.split(' ')
  return m === b.split(' ')[1] ? `${d} – ${b}` : `${a} – ${b}`
}
