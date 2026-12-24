import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoPlan, LATE_ONE, LAUNCH, makeItems } from '../src/engine/demo.ts'
import { fromIso, toDay, toWork, toWorkBack } from '../src/engine/dates.ts'
import { compare, sorted } from '../src/engine/arrange.ts'
import { dateOrder, guessMapping, parseTable, readDate, toItems, writeTable } from '../src/engine/csv.ts'
import { parseFilter, suggest } from '../src/engine/query.ts'
import { placeOf, places } from '../src/engine/places.ts'
import { reschedule, slack } from '../src/engine/schedule.ts'
import { VERSION } from '../src/versions.ts'
import pkg from '../package.json' with { type: 'json' }
import { namesIn } from '../src/engine/items.ts'

const named = (items: ReturnType<typeof makeItems>, title: string) => [...items.values()].find((i) => i.title === title)!

test('working days skip weekends and come back the same', () => {
  const fri = fromIso('2026-12-18')
  assert.equal(toDay(toWork(fri)), fri)
  assert.equal(toDay(toWork(fri) + 1), fromIso('2026-12-21'))
  assert.equal(toDay(toWork(fri + 1)), fromIso('2026-12-21'))
  assert.equal(toDay(toWorkBack(fri + 2)), fri)
  for (let w = 14000; w < 14100; w++) assert.equal(toWork(toDay(w)), w)
})

test('the demo is 300 items in a plan that holds together', () => {
  const items = makeItems()
  assert.equal(items.size, 300)
  assert.equal(new Set([...items.values()].map((i) => i.title)).size, 300)
  for (const i of items.values())
    for (const d of i.deps) {
      const before = items.get(d)!
      assert.ok(before.start! + before.len <= i.start!, `${i.title} starts before ${before.title} ends`)
      if (i.status === 'done') assert.equal(before.status, 'done')
    }
})

test('the late supplier decides the launch date', () => {
  const items = makeItems()
  const late = named(items, LATE_ONE)
  assert.equal(slack(items).get(late.id), 0)
  const launch = named(items, LAUNCH)
  const moved = reschedule(items, new Map([[late.id, { start: late.start!, len: late.len + 10 }]]))
  assert.equal(moved.get(launch.id)!.start, launch.start! + 10)
  assert.ok(moved.size > 20)
})

test('moving something earlier pulls nothing with it', () => {
  const items = makeItems()
  const late = named(items, LATE_ONE)
  assert.equal(reschedule(items, new Map([[late.id, { start: late.start! - 3, len: late.len }]])).size, 1)
})

test('after a push, nothing unfinished starts before what it waits for', () => {
  const items = makeItems()
  const late = named(items, LATE_ONE)
  const moved = reschedule(items, new Map([[late.id, { start: late.start! + 25, len: late.len }]]))
  const at = (id: number) => moved.get(id) ?? { start: items.get(id)!.start!, len: items.get(id)!.len }
  for (const i of items.values()) if (i.status !== 'done') for (const d of i.deps) assert.ok(at(d).start + at(d).len <= at(i.id).start)
})

test('filters', () => {
  const items = [...makeItems().values()]
  const count = (q: string) => items.filter(parseFilter(q).test).length
  assert.ok(count('is:late') > 1)
  assert.equal(count('is:undated'), 9)
  assert.equal(count('owner:kofi') + count('-owner:kofi'), 300)
  assert.equal(count('status:inprogress'), count('status:doing'))
  assert.deepEqual(parseFilter('nope:1 hinge').unknown, ['nope:1'])
  assert.equal(count('status:'), 300)
})

test('filters by date, phrase and explains mistakes', () => {
  const items = [...makeItems().values()]
  const count = (q: string) => items.filter(parseFilter(q).test).length
  assert.equal(count('due<today') + count('due:today') + count('due>today') + count('is:undated'), 300)
  assert.equal(count('"inner tray"'), 5)
  assert.ok(count('team:suppliers due<7d') > 0)
  assert.match(parseFilter('due<soon').problems[0], /isn't a date/)
  assert.match(parseFilter('is:latte').problems[0], /isn't known/)
  assert.ok(suggest('hinge kof', ['Kofi'], []).some((s) => s.text === 'hinge owner:kofi '))
  assert.deepEqual(suggest('is:late', [], []), [])
})

test('sorting by two things, with empty values last both ways', () => {
  const items = [...makeItems().values()]
  const by = (desc: boolean) => [...items].sort(compare([{ by: 'date', desc }, { by: 'title', desc: false }]))
  for (const desc of [false, true]) assert.deepEqual(sorted([...items], [{ by: 'date', desc }, { by: 'title', desc: false }]), by(desc))
  for (const list of [by(false), by(true)]) assert.ok(list.slice(-9).every((i) => i.start === null))
  const up = by(false).filter((i) => i.start !== null)
  for (let n = 1; n < up.length; n++) {
    const [a, b] = [up[n - 1], up[n]]
    assert.ok(a.start! + a.len < b.start! + b.len || (a.start! + a.len === b.start! + b.len && a.title.localeCompare(b.title, 'en', { numeric: true }) <= 0))
  }
})

test('tables: separators, quotes and line breaks', () => {
  assert.deepEqual(parseTable('a,b\r\n"x, ""y""","1\n2"\r\n\r\n,\r\n'), [['a', 'b'], ['x, "y"', '1\n2']])
  assert.deepEqual(parseTable('a;b,c\n1;2'), [['a', 'b,c'], ['1', '2']])
  assert.deepEqual(parseTable('\ufeffa\tb\n1\t'), [['a', 'b'], ['1', '']])
})

test('dates people write', () => {
  const day = fromIso('2027-04-03')
  for (const t of ['2027-04-03', '03/04/2027', '3.4.27', '3 Apr 2027', 'April 3, 2027', '2027-04-03T10:00']) assert.equal(readDate(t, 'dmy'), day, t)
  assert.equal(readDate('04/03/2027', 'mdy'), day)
  assert.equal(readDate('31/02/2027', 'dmy'), null)
  assert.equal(dateOrder(['03/04/2027', '25/04/2027']), 'dmy')
  assert.equal(dateOrder(['03/04/2027']), null)
})

test('the demo survives a trip through a file', () => {
  const items = [...makeItems().values()]
  const [head, ...rows] = parseTable(writeTable(items))
  const back = toItems(rows, guessMapping(head), 'dmy')
  assert.deepEqual(back.problems, [])
  assert.deepEqual(back.items, items.map((i, n) => ({ ...i, order: n })))
})

test('a messy file is read as far as possible, and says what went wrong', () => {
  const text = 'Task,Assignee,State,Start,Due,ID,Predecessors\n=SUM(A1),Ann,Finished,2027-01-04,2027-01-08,1,3\n,Bob,,,,2,\nLoop,,Weird,soon,,3,1\nLate,,,2027-02-10,2027-02-01,4,9'
  const [head, ...rows] = parseTable(text)
  const { items, problems } = toItems(rows, guessMapping(head), 'dmy')
  assert.deepEqual(items.map((i) => [i.title, i.owner, i.status, i.len, i.deps]), [['=SUM(A1)', 'Ann', 'done', 5, []], ['Loop', 'Nobody', 'todo', 1, []], ['Late', 'Nobody', 'todo', 1, []]])
  assert.equal(problems.length, 6)
  assert.deepEqual(problems.find((p) => p.what.includes('no name'))!.rows, [3])
  assert.match(writeTable(items), /'=SUM/)
})

test('slack copes with a very long chain', () => {
  const items = new Map(Array.from({ length: 20_000 }, (_, n) => [n, { id: n, start: n, len: 1, deps: n ? [n - 1] : [], status: 'todo' }]))
  assert.equal(slack(items).get(0), 0)
})

test('a place in the sidebar shows exactly as many items as it says', () => {
  const plan = demoPlan()
  const base = [...plan.items.values()][0]
  // Names that begin alike, or hold a comma, have to stay apart.
  const odd = ['Ann', 'Anna', 'Ann Lee', 'Lee, Ann'].map((owner, n) => ({ ...base, id: 9000 + n, owner, stream: n % 2 ? 'Design' : 'Design ops' }))
  for (const o of odd) plan.items.set(o.id, o)
  const p = places({ items: plan.items, ...namesIn(plan.items.values()) })
  for (const x of [...p.views, ...p.teams, ...p.people]) assert.equal([...plan.items.values()].filter(parseFilter(x.filter).test).length, x.count, x.filter)
  assert.equal(p.people.find((x) => x.name === 'Ann')!.count, 1)
  assert.equal(placeOf(p, 'owner:kofi ')?.name, 'Kofi')
  assert.equal(placeOf(p, 'owner:kofi hinge'), undefined)
})

test('the version people see is the version of the package', () => assert.equal(VERSION, pkg.version))
