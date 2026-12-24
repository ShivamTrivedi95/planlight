import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LATE_ONE, LAUNCH, makeItems } from '../src/data.ts'
import { fromIso, toDay, toWork, toWorkBack } from '../src/dates.ts'
import { parseFilter } from '../src/query.ts'
import { reschedule, slack } from '../src/schedule.ts'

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
