// The five promises, with real pointer and keyboard input on the built version.
import { start } from './setup.mjs'
const shots = process.argv[2]
const { page, check, done } = await start({ colorScheme: 'dark' })
const st = (f) => page.evaluate(`(${f})(window.views.get(), window.views)`)
const idOf = (t) => page.evaluate((t) => [...window.views.get().items.values()].find((i) => i.title === t).id, t)
const box = (id, inner = '') => page.locator(`[data-item="${id}"] ${inner}`.trim()).first().boundingBox()
const settle = () => page.waitForTimeout(420)
const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` })

const late = await idOf('First batch of diffusers'), launch = await idOf('Launch day'), flicker = await idOf('Run the flicker test')
const before = await st('(s) => JSON.stringify([...s.items.values()])')

// 1. place survives
await page.locator(`[data-item="${flicker}"]`).click()
await page.keyboard.press('x')
const y0 = (await box(flicker)).y
for (const k of ['2', '3', '1']) {
  await page.keyboard.press(k); await settle()
  const b = await box(flicker)
  check(`place after ${k}`, Math.abs(b.y - y0) < 40, `${y0} -> ${b.y}`)
}
check('selection, focus and panel survive', await st(`(s) => s.selected.has(${flicker}) && s.focus === ${flicker} && s.open`))
// a far away item with nothing focused
await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
await page.locator('.list').evaluate((e) => (e.scrollTop = 6000)); await page.waitForTimeout(80)
check('rows are drawn after a big scroll', await page.evaluate(() => { const el = document.elementFromPoint(500, 400).closest('[data-item]'); return !!el?.querySelector('[data-title]') }))

// 2. mid-flight pictures
if (shots) {
  await page.locator('.list').evaluate((e) => (e.scrollTop = 0))
  await page.evaluate((id) => { window.views.focusItem(id, false) }, flicker)
  for (const [k, n] of [['2', 'list-board'], ['3', 'board-gantt'], ['1', 'gantt-list']]) {
    await page.keyboard.press(k); await page.evaluate(() => document.getAnimations().forEach((a) => a.updatePlaybackRate(1 / 6))); await page.waitForTimeout(330); await shot(n); await page.waitForTimeout(2300)
  }
}

// 3. the late supplier, dragged in the Gantt
await page.keyboard.press('Escape')
await page.locator('.sidebar .place.late').click()
await page.keyboard.press('3'); await settle()
await page.locator(`[data-item="${late}"] .label`).click(); await page.waitForTimeout(150)
const b = await box(late, '.bar')
await page.mouse.move(b.x + b.width / 2, b.y + 10); await page.mouse.down()
await page.mouse.move(b.x + b.width / 2 + 60, b.y + 12, { steps: 4 })
await page.mouse.move(b.x + b.width / 2 + 14 * 14, b.y + 12, { steps: 8 })
await page.waitForTimeout(150); await shot('gantt-drag')
const tip = await page.locator('.tip').innerText()
await page.mouse.up(); await settle()
const moved = await st(`(s, v) => [s.items.get(${late}).start, s.items.get(${launch}).start, s.past.length, s.past.at(-1)?.after.size]`)
const orig = JSON.parse(before), was = (id) => orig.find((i) => i.id === id).start
check('bar moved ten working days', moved[0] - was(late) === 10, `by ${moved[0] - was(late)}`)
check('launch moved with it', moved[1] - was(launch) >= 9, `by ${moved[1] - was(launch)}, tip: ${tip.replaceAll('\n', ' | ')}`)
check('one undo step', moved[2] === 1, `${moved[3]} items`)
await page.keyboard.press('2'); await settle()
await page.keyboard.press('z'); await settle(); await shot('undo-on-board')
check('undone from the board', (await st('(s) => JSON.stringify([...s.items.values()])')) === before)
await page.keyboard.press('Shift+Z'); await settle()
check('redo', (await st(`(s) => s.items.get(${late}).start`)) === moved[0])
await page.keyboard.press('z'); await settle()

// Escape cancels a drag
await page.keyboard.press('3'); await settle()
const c = await box(late, '.bar')
await page.mouse.move(c.x + 60, c.y + 10); await page.mouse.down(); await page.mouse.move(c.x + 200, c.y + 10, { steps: 4 })
await page.keyboard.press('Escape'); await page.mouse.up(); await settle()
check('Escape cancels a drag', (await st('(s) => JSON.stringify([...s.items.values()])')) === before && (await st('(s) => s.view')) === 'gantt')

// 4. an edit that leaves the filter stays, dimmed
await page.locator('#filter').fill('status:doing'); await page.evaluate(() => document.activeElement.blur())
await page.keyboard.press('1'); await settle()
const row = page.locator(`[data-item="${late}"]`)
await row.locator('[data-pick=status]').click(); await page.getByRole('menuitemradio', { name: 'Done' }).click(); await settle()
check('edited row stays, dimmed', /dim/.test(await row.getAttribute('class')))
await shot('held')
await page.locator('#filter').fill(''); await page.evaluate(() => document.activeElement.blur())
await page.keyboard.press('z'); await settle()

// 5. board: drag one, drag several, drop in a sorted column
await page.keyboard.press('Escape'); await page.keyboard.press('2'); await settle()
const drag = async (id, col, name) => {
  await page.evaluate((id) => window.views.focusItem(id, false), id)
  const a = await box(id), t = await page.locator(`[data-col="${col}"]`).boundingBox()
  await page.mouse.move(a.x + 60, a.y + 14); await page.mouse.down()
  await page.mouse.move(a.x + 90, a.y + 30, { steps: 3 }); await page.mouse.move(t.x + 90, t.y + 180, { steps: 8 })
  if (name) { await page.waitForTimeout(100); await shot(name) }
  await page.mouse.up(); await settle()
}
await drag(flicker, 'doing', 'board-drag')
check('card moved', (await st(`(s) => s.items.get(${flicker}).status`)) === 'doing')
check('landed where the line was', await st(`(s, v) => { const g = v.shown().groups[1].items; const n = g.findIndex((i) => i.id === ${flicker}); return n > 0 && n < 4 }`))
await page.keyboard.press('z'); await settle()
const three = await st('(s, v) => v.shown().groups[0].items.slice(0, 3).map((i) => i.id)')
await page.evaluate((ids) => ids.forEach((id) => window.views.toggleSelect(id)), three)
await drag(three[0], 'review')
check('three cards moved, in order', await st(`(s, v) => { const ids = v.shown().groups[2].items.map((i) => i.id); const n = ids.indexOf(${three[0]}); return n >= 0 && ids[n + 1] === ${three[1]} && ids[n + 2] === ${three[2]} }`))
await page.keyboard.press('z'); await settle()
check('one undo for all three', (await st('(s) => JSON.stringify([...s.items.values()])')) === before)
await page.keyboard.press('Escape')
await page.locator('.choose button').nth(1).click(); await page.getByRole('option', { name: 'Due date' }).click(); await settle()
await drag(flicker, 'doing')
check('sorted drop explains itself', /sorted by due date/.test(await page.locator('.toast').innerText()))
await page.keyboard.press('z')

check('nothing left flying', (await page.locator('.travel, [data-flying]').count()) === 0)
await done()
