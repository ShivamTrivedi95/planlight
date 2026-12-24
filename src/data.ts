import { TODAY_WORK } from './dates.ts'

export const STATUSES = ['todo', 'doing', 'review', 'done'] as const
export type Status = (typeof STATUSES)[number]
export const STATUS_NAMES: Record<Status, string> = { todo: 'To do', doing: 'In progress', review: 'In review', done: 'Done' }

export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]
export const PRIORITY_NAMES: Record<Priority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' }

export const OWNERS = ['Maya', 'Tomas', 'Ines', 'Kofi', 'Lena', 'Arjun', 'Yuki', 'Nobody'] as const
export type Owner = (typeof OWNERS)[number]

export const STREAMS = ['Design', 'Electronics', 'Optics', 'Firmware', 'Suppliers', 'Testing', 'Packaging', 'Launch'] as const
export type Stream = (typeof STREAMS)[number]

export type Item = {
  id: number
  title: string
  stream: Stream
  status: Status
  owner: Owner
  priority: Priority
  /** First working day, or null when nobody has planned it. */
  start: number | null
  /** Length in working days. */
  len: number
  milestone: boolean
  deps: number[]
  order: number
}

/** The part whose late delivery holds everything up. */
export const LATE_ONE = 'First batch of diffusers'
export const LAUNCH = 'Launch day'

const STEPS: Record<Stream, { offset: number; apart: number; steps: ((p: string) => string)[]; parts: string[] }> = {
  Design: {
    offset: 0,
    apart: 3,
    steps: [(p) => `Sketch the ${p}`, (p) => `Model the ${p} in CAD`, (p) => `Print a test ${p}`, (p) => `Try the ${p} with ten people`, (p) => `Freeze the ${p} drawings`],
    parts: ['arm', 'base', 'shade', 'hinge', 'control dial', 'cable exit', 'foot ring'],
  },
  Electronics: {
    offset: 6,
    apart: 4,
    steps: [(p) => `Draw the ${p} schematic`, (p) => `Lay out the ${p}`, (p) => `Build the first ${p}`, (p) => `Measure heat on the ${p}`, (p) => `Finish the ${p}`],
    parts: ['LED driver', 'touch sensor', 'power stage', 'light sensor', 'wireless module', 'main board', 'dimming circuit'],
  },
  Optics: {
    offset: 0,
    apart: 5,
    steps: [(p) => `Compare options for the ${p}`, (p) => `Simulate the ${p}`, (p) => `Make a sample ${p}`, (p) => `Measure the ${p}`, (p) => `Choose the final ${p}`],
    parts: ['diffuser', 'lens', 'reflector', 'warm LED', 'cool LED', 'glare shield', 'mixing chamber'],
  },
  Firmware: {
    offset: 26,
    apart: 3,
    steps: [(p) => `Describe how ${p} should behave`, (p) => `Build ${p}`, (p) => `Tune ${p} on real boards`, (p) => `Fix odd cases in ${p}`, (p) => `Release ${p}`],
    parts: ['dimming', 'colour temperature', 'touch gestures', 'wake-up light', 'the sleep timer', 'wireless updates', 'factory test mode'],
  },
  Suppliers: {
    offset: 16,
    apart: 2,
    steps: [(p) => `Find three suppliers for ${p}`, (p) => `Compare quotes for ${p}`, (p) => `Order sample ${p}`, (p) => `Make tooling for ${p}`, (p) => `First batch of ${p}`],
    parts: ['diffusers', 'arms', 'base castings', 'hinges', 'power adapters', 'touch panels', 'LED strips', 'screws and clips'],
  },
  Testing: {
    offset: 37,
    apart: 1,
    steps: [(p) => `Plan the ${p} test`, (p) => `Build a rig for the ${p} test`, (p) => `Run the ${p} test`, (p) => `Fix what the ${p} test found`, (p) => `Repeat the ${p} test`],
    parts: ['drop', 'heat', 'water splash', 'electrical safety', 'hinge wear', 'flicker', 'radio'],
  },
  Packaging: {
    offset: 42,
    apart: 3,
    steps: [(p) => `Sketch the ${p}`, (p) => `Write copy for the ${p}`, (p) => `Print a sample ${p}`, (p) => `Check the ${p} with a real lamp`, (p) => `Order the ${p}`],
    parts: ['gift box', 'inner tray', 'quick start guide', 'label set', 'shipping carton', 'spare parts bag', 'shop display'],
  },
  Launch: {
    offset: 44,
    apart: 3,
    steps: [(p) => `Plan the ${p}`, (p) => `Draft the ${p}`, (p) => `Get feedback on the ${p}`, (p) => `Finish the ${p}`, (p) => `Publish the ${p}`],
    parts: ['product photos', 'launch film', 'shop page', 'press kit', 'support articles', 'reviewer mailing', 'launch email'],
  },
}

const LOOSE = [
  'Decide on a second colour',
  'Ask the museum shop about stocking it',
  'Name the warm light setting',
  'Look into a wall-mounted version',
  'Collect ideas for the next lamp',
  'Find a photographer for customer homes',
  'Write down what we learned about hinges',
  'Try recycled aluminium for the base',
  'Check if the dial works with gloves',
]

/** The same small random generator every time, so the demo never changes between visits. */
function randomness(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeItems(today = TODAY_WORK): Map<number, Item> {
  const rand = randomness(11)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
  const list: Item[] = []
  const byTitle = new Map<string, Item>()
  const people: Record<Stream, Owner[]> = {
    Design: ['Maya', 'Lena'], Electronics: ['Tomas', 'Arjun'], Optics: ['Ines', 'Maya'], Firmware: ['Arjun', 'Yuki'],
    Suppliers: ['Kofi', 'Kofi', 'Tomas'], Testing: ['Ines', 'Tomas', 'Yuki'], Packaging: ['Lena', 'Maya'], Launch: ['Yuki', 'Lena', 'Kofi'],
  }
  const add = (title: string, stream: Stream, start: number | null, len: number, deps: number[], milestone = false) => {
    const item: Item = {
      id: list.length + 1, title, stream, status: 'todo', owner: rand() < 0.07 ? 'Nobody' : pick(people[stream]),
      priority: rand() < 0.08 ? 'urgent' : rand() < 0.3 ? 'high' : rand() < 0.65 ? 'medium' : 'low',
      start, len, milestone, deps, order: 0,
    }
    list.push(item)
    byTitle.set(title, item)
    return item
  }
  const endOf = (id: number) => list[id - 1].start! + list[id - 1].len
  const find = (stream: Stream, step: number, part: number) => byTitle.get(STEPS[stream].steps[step](STEPS[stream].parts[part]))!.id

  /** What a step waits for in other teams. */
  const across = (stream: Stream, step: number, p: number): number[] => {
    if (stream === 'Firmware' && step === 2) return [find('Electronics', 2, p)]
    if (stream === 'Suppliers' && step === 2) return p === 0 ? [find('Optics', 4, 0)] : [find('Design', 3, p % 7)]
    if (stream === 'Suppliers' && step === 3) return [find('Design', 4, p % 7)]
    if (stream === 'Testing' && step === 2) return [find('Suppliers', 4, 0), find('Suppliers', 4, 1 + (p % 7))]
    if (stream === 'Testing' && step === 3 && p > 4) return [find('Firmware', 3, p % 7)]
    if (stream === 'Packaging' && step === 3) return [find('Suppliers', 4, 1 + (p % 7))]
    if (stream === 'Launch' && step === 2) return [find('Testing', 2, p)]
    if (stream === 'Launch' && step === 4) return [find('Testing', 4, p)]
    return []
  }

  for (const stream of STREAMS) {
    const { offset, apart, steps, parts } = STEPS[stream]
    parts.forEach((part, p) => {
      let previous: number | null = null
      steps.forEach((name, step) => {
        const title = name(part)
        const deps = [...(previous ? [previous] : []), ...across(stream, step, p)]
        const free = deps.length ? Math.max(...deps.map(endOf)) : offset + p * apart + Math.floor(rand() * 4)
        // The diffuser is slow at every step, which is why everyone ends up waiting for it. The flicker test it feeds is slow too.
        const len = title === LATE_ONE ? 15 : title.endsWith('for diffusers') ? 7 : stream === 'Testing' && p === 5 && step > 1 ? 12 : 3 + Math.floor(rand() * 6)
        previous = add(title, stream, free, len, deps).id
      })
    })
  }
  const lastOf = (stream: Stream, step = 4) => STEPS[stream].parts.map((_, p) => find(stream, step, p))
  const milestone = (title: string, stream: Stream, deps: number[]) => add(title, stream, Math.max(...deps.map(endOf)), 1, deps, true).id
  milestone('Design frozen', 'Design', lastOf('Design'))
  milestone('First working lamp', 'Electronics', lastOf('Electronics', 2))
  milestone('All parts in the building', 'Suppliers', lastOf('Suppliers'))
  const tested = milestone('Every test passed', 'Testing', lastOf('Testing'))
  const boxed = milestone('Boxes on the truck', 'Packaging', [...lastOf('Packaging'), tested])
  milestone(LAUNCH, 'Launch', [...lastOf('Launch'), boxed])
  for (const title of LOOSE) add(title, pick(['Design', 'Launch', 'Optics'] as const), null, 3, [])

  // Slide the whole plan so the late supplier was due three working days ago.
  const late = byTitle.get(LATE_ONE)!
  const shift = today - 3 - (late.start! + late.len - 1)
  for (const i of list) if (i.start !== null) i.start += shift

  // Status follows from the dates: nothing is finished before the things it waits for.
  const planned = list.filter((i) => i.start !== null).sort((a, b) => a.start! - b.start!)
  for (const i of planned) {
    const ready = i.deps.every((d) => list[d - 1].status === 'done')
    const end = i.start! + i.len - 1
    const slipped = i === late || (!i.milestone && end < today && end >= today - 6 && rand() < 0.22)
    if (!ready) continue
    if (end < today && !slipped) i.status = 'done'
    else if (i.start! <= today) i.status = i !== late && rand() < 0.35 ? 'review' : 'doing'
  }
  late.priority = 'urgent'
  late.owner = 'Kofi'

  // Starting order: by date within each group, with the unplanned ones last.
  ;[...list].sort((a, b) => (a.start ?? 1e9) - (b.start ?? 1e9) || a.id - b.id).forEach((i, n) => (i.order = n))
  return new Map(list.map((i) => [i.id, i]))
}
