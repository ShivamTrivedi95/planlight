// The full list: naming, adding, deleting, columns, commands, suggestions, and spreadsheets in and out.
import { chooseFile, start } from './setup.mjs'
const { page, check, done, id, st, settle } = await start({ permissions: ['clipboard-read', 'clipboard-write'] })
const k = async (...keys) => { for (const x of keys) await page.keyboard.press(x) }
const on = () => page.evaluate(() => Number(document.activeElement?.closest('[data-item]')?.dataset.item) || null)
const all = () => st('(s) => JSON.stringify([...s.items.values()].sort((a, b) => a.id - b.id))')
const heads = () => page.evaluate(() => [...document.querySelectorAll('.head')].map((h) => h.className.match(/c-(\w+)/)[1]))
const flicker = await id('Run the flicker test'), before = await all()

// Naming
await page.locator(`[data-item="${flicker}"] [data-title]`).dblclick(); await settle(150)
await k('Control+a'); await page.keyboard.type('Run the glare test'); await k('Enter'); await settle(200)
check('double-click renames in place, focus stays on the row', (await st(`(s) => s.items.get(${flicker}).title`)) === 'Run the glare test' && (await on()) === flicker)
await k('F2'); await page.keyboard.type('nope'); await k('Escape'); await settle(100)
check('Escape leaves the name alone', (await st(`(s) => s.items.get(${flicker}).title`)) === 'Run the glare test' && (await on()) === flicker)
await k('z'); await settle(250); check('undone', (await all()) === before)

// Adding and deleting
await k('n'); await settle(150); await page.keyboard.type('Check the finish'); await k('Enter'); await settle(200)
const added = await on()
check('N adds an item below, in the same group', await st(`(s, v) => { const g = v.shown().groups[0].items.map((i) => i.id); return s.items.get(${added}).title === 'Check the finish' && g.indexOf(${added}) === g.indexOf(${flicker}) + 1 }`))
await k('z'); await settle(250); check('adding and naming is one undo', (await all()) === before)
await k('n'); await settle(150); await k('Escape'); await settle(150)
check('a new item nobody names goes away', (await all()) === before && (await st('(s) => s.past.length')) === 0)
await page.evaluate((i) => window.views.focusItem(i, false, true), flicker); await k('Delete'); await settle(250)
check('Delete removes it and the links to it', await st(`(s) => !s.items.has(${flicker}) && [...s.items.values()].every((i) => !i.deps.includes(${flicker}))`))
check('and your place moves to a neighbour', (await on()) !== null && (await on()) !== flicker)
await k('z'); await settle(250); check('undo brings back the item and its links', (await all()) === before)

// Columns
await page.locator('[data-head=owner]').focus(); await k('Alt+ArrowLeft'); await settle(100)
check('Alt+arrow moves a column', (await heads()).indexOf('owner') === (await heads()).indexOf('priority') - 1 && await page.evaluate(() => document.activeElement.dataset.head === 'owner'), (await heads()).join())
const a = await page.locator('.head.c-stream').boundingBox(), b = await page.locator('.head.c-status').boundingBox()
await page.mouse.move(a.x + 20, a.y + 15); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y + 15, { steps: 10 }); await page.mouse.up(); await settle(150)
check('dragging a heading moves its column, without sorting', (await heads()).indexOf('stream') === (await heads()).indexOf('status') - 1 && (await st('(s) => s.sorts.length')) === 0, (await heads()).join())
await page.locator('[data-head=priority]').click(); await page.locator('[data-head=title]').click({ modifiers: ['Shift'] }); await settle(200)
check('Shift and a click adds a second sort', await st(`(s, v) => { const g = v.shown().groups[0].items, p = ['urgent', 'high', 'medium', 'low']; return s.sorts.length === 2 && g.every((i, n) => !n || p.indexOf(g[n - 1].priority) < p.indexOf(i.priority) || (g[n - 1].priority === i.priority && g[n - 1].title.toLowerCase() <= i.title.toLowerCase())) }`))
const order = await heads()
await page.reload(); await page.waitForSelector('[data-title]'); check('columns are remembered after a refresh', (await heads()).join() === order.join())

// Finding
await page.locator('#filter').click(); await page.keyboard.type('hinge le'); await settle(250); await k('ArrowDown'); await k('Enter'); await settle(150)
check('a suggestion finishes the word', (await st('(s) => s.filter')) === 'hinge owner:lena ', await st('(s) => s.filter'))
await k('Escape'); await k('Escape'); await settle(100); check('Escape clears the filter', (await st('(s) => s.filter')) === '')
await page.locator('#filter').click(); await page.keyboard.type('due<soon'); await settle(100); check('a mistake is explained', /isn't a date/.test(await page.locator('#filter-note').innerText())); await k('Escape', 'Escape')
await k('Control+k'); await settle(250); await page.keyboard.type('flicker run'); await settle(200); await k('Enter'); await settle(300)
check('Ctrl+K finds an item and goes to it', (await on()) === flicker)
await k('Control+k'); await settle(250); await page.keyboard.type('gantt'); await settle(150); await k('Enter'); await settle(500)
check('Ctrl+K runs a command', (await st('(s) => s.view')) === 'gantt' && (await page.locator('.gantt').count()) === 1); await k('1'); await settle()

// Copy and paste
await page.evaluate((i) => window.views.focusItem(i, false, true), flicker); await k('Control+c'); await settle(100)
const copied = await page.evaluate(() => navigator.clipboard.readText())
check('copies as spreadsheet rows', /^Reference\tName\t/.test(copied) && copied.includes('Run the flicker test'))
await page.evaluate(() => navigator.clipboard.writeText('Name\tOwner\tDue\nOrder ribbon\tKofi\t2027-01-15\nOrder cards\tSam\t2027-01-18')); await k('Control+v'); await settle(300)
check('pastes rows as items, new people included', await st(`(s) => { const x = [...s.items.values()].slice(-2); return x[0].title === 'Order ribbon' && x[1].owner === 'Sam' && x[1].start !== null && s.owners.includes('Sam') }`))
await k('z'); await settle(250); check('one undo for the paste', (await st('(s) => s.items.size')) === 300)

// A file
await page.evaluate(() => window.views.set({ dialog: 'import' })); await settle(300); await chooseFile(page)
const said = await page.locator('.problems').innerText()
check('the import says what it could not read', /Row 3 has no name/.test(said) && /start date/.test(said) && /status/.test(said))
await page.getByRole('button', { name: 'Open 3 items' }).click(); await settle(400)
check('opens as its own plan', (await st('(s) => s.items.size')) === 3 && (await page.title()).startsWith('Office move'))
for (const v of ['2', '3', '1']) { await k(v); await settle(300) }
check('and works in every view', (await page.locator('.row').count()) === 3)
const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+k').then(() => settle(250)).then(() => page.keyboard.type('csv')).then(() => settle(150)).then(() => k('ArrowDown', 'Enter'))])
check('saves as CSV', file.suggestedFilename() === 'Office move.csv', file.suggestedFilename())
await page.evaluate(() => window.views.openDemo()); await settle(300); await page.getByRole('button', { name: 'Go back' }).click(); await settle(300)
check('Go back returns to the plan before', (await st('(s) => s.items.size')) === 3)
await done()
