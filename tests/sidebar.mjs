// The sidebar, pinned on a desktop and sliding in everywhere else. node tests/sidebar.mjs [folder for pictures]
import { setFold, start } from './setup.mjs'
const dir = process.argv[2]
const { page, check, done, axe, id, st, settle } = await start({ colorScheme: 'dark' })
const shot = async (n) => { if (dir) await page.screenshot({ path: `${dir}/side-${n}.png` }) }
const k = async (...keys) => { for (const x of keys) await page.keyboard.press(x) }
const h1 = () => page.locator('h1').innerText()
const place = (name) => page.locator('.sidebar nav .place').filter({ has: page.getByText(name, { exact: true }) })
const on = () => page.evaluate(() => document.activeElement?.querySelector('.name')?.textContent ?? document.activeElement?.textContent)

await shot('dark'); await axe('sidebar, dark')
await place('Packaging').click(); await settle(150)
const said = Number(await place('Packaging').locator('small').innerText())
check('a team shows as many items as its number', (await st('(s, v) => v.shown(s).count')) === said && said > 0, String(said))
check('and is marked, named above, and written in the filter', (await place('Packaging').getAttribute('aria-current')) === 'true' && (await h1()) === 'Packaging' && (await st('(s) => s.filter')) === 'team:packaging')
await k('n'); await settle(150); await page.keyboard.type('Fold the lid'); await k('Enter'); await settle(150)
check('a new item there belongs to that team', await st("(s) => [...s.items.values()].find((i) => i.title === 'Fold the lid').stream === 'Packaging'")); await k('z'); await settle(250)
await k('2'); await settle(); check('the place stays when the view changes', (await h1()) === 'Packaging' && (await page.locator('.board').count()) === 1); await shot('board'); await k('3'); await settle(); await shot('gantt'); await k('1'); await settle()
await page.locator('#filter').click(); await page.keyboard.type(' print'); await settle(150); check('typing more leaves the place', (await h1()) === 'Filtered items' && (await page.locator('.sidebar [aria-current]').count()) === 0)
await k('Escape'); await k('Escape'); await settle(100)

// Keyboard: one stop, arrows inside
const stops = await page.evaluate(() => [...document.querySelectorAll('.sidebar nav button')].filter((b) => b.tabIndex === 0).length)
check('the places are one Tab stop', stops === 1, String(stops))
await place('All items').focus(); await k('ArrowDown'); check('arrows move between places', (await on()) === 'Late', await on())
await k('Enter'); await settle(150); check('Enter goes there', (await h1()) === 'Late' && (await st('(s) => s.filter')) === 'is:late')
await k('End', 'Home', 'Enter'); await settle(150); check('Home and End', (await h1()) === 'All items')
await page.getByRole('button', { name: 'Teams' }).click(); await settle(400); check('a section folds', !(await place('Packaging').isVisible()))
await page.reload(); await page.waitForSelector('[data-title]'); check('and stays folded after a refresh', !(await place('Packaging').isVisible()) && (await place('Kofi').count()) === 1)
await page.getByRole('button', { name: 'Teams' }).click()

// Numbers follow the work
const late = await id('First batch of diffusers'), n0 = Number(await place('Late').locator('small').innerText())
await page.evaluate((i) => window.views.setField([i], 'status', 'done'), late); await settle(200)
check('finishing a late item lowers the number', Number(await place('Late').locator('small').innerText()) === n0 - 1); await k('z'); await settle(300)

// Its other buttons
await page.locator('.plan').click(); await settle(200); await axe('plan menu'); await shot('menu'); await k('Escape'); await settle(200)
await page.locator('.sidebar').getByRole('button', { name: /New item/ }).click(); await settle(200); await page.keyboard.type('Check the cable'); await k('Enter'); await settle(200)
check('New item', await st("(s) => [...s.items.values()].some((i) => i.title === 'Check the cable')")); await k('z'); await settle(250)
await page.locator('.sidebar').getByRole('button', { name: /Search/ }).click(); await settle(300); check('Search opens the commands', (await st('(s) => s.dialog')) === 'commands'); await k('Escape'); await settle(300)
const f = await id('Run the flicker test'); await page.evaluate((i) => window.views.focusItem(i, false, true), f); await k('['); await settle(600)
check('[ hides it, and your item keeps focus', !(await page.locator('.sidebar').isVisible()) && (await h1()) === 'Lamp launch' && await page.evaluate((i) => document.activeElement?.dataset.item === String(i), f)); await shot('hidden')
await page.reload(); await page.waitForSelector('[data-title]'); check('and it stays hidden', !(await page.locator('.sidebar').isVisible()))
await page.getByRole('button', { name: 'Show sidebar' }).click(); 
await settle(120); const half = (await page.locator('.slot').boundingBox()).width; await k('['); await settle(60); const back = (await page.locator('.slot').boundingBox()).width; await k('['); await settle(600)
check('it opens gradually, and can turn back halfway without a jump', half > 5 && half < 235 && back > 0 && back < 240, `${Math.round(half)} then ${Math.round(back)} px`)
check('the button brings it back', await page.locator('.sidebar').isVisible() && (await page.locator('.slot').boundingBox()).width === 240)
await place('All items').focus(); await k('['); check('hiding it from inside leaves focus on its button', await page.evaluate(() => document.activeElement?.ariaLabel === 'Show sidebar')); await k('['); await settle(600)
await page.getByRole('button', { name: /What’s new/ }).click(); await settle(300); check('version history opens on the current version', /^0\.5\.0\s+You’re on this/.test(await page.locator('.versions ol').innerText())); await shot('versions'); await k('Escape'); await settle(300)

// Many people
await page.evaluate(() => { const V = window.views, s = V.get(), items = [...s.items.values()].map((i, n) => ({ ...i, owner: `Person ${n % 40}` })); V.openPlan({ name: 'A plan with a very long name that will not fit', items: new Map(items.map((i) => [i.id, i])), owners: [...new Set(items.map((i) => i.owner)), 'Nobody'], streams: s.streams, goal: s.goal }) }); await settle(200)
check('a long list of people is cut short', (await page.locator('.sidebar .avatar').count()) === 8); await shot('many')
await page.getByRole('button', { name: 'Show all 40' }).click(); check('and opens, with focus on the next name', (await page.locator('.sidebar .avatar').count()) === 40 && (await on()) === 'Person 8', await on())

// Where there's no room beside the work
for (const [name, width, height] of [['tablet', 820, 1180], ['phone', 390, 844]]) {
  await page.setViewportSize({ width, height }); await page.reload(); await page.waitForSelector('[data-title]'); await settle(400)
  check(`${name}: out of the way at first`, (await page.locator('.sidebar').count()) === 0)
  await page.getByRole('button', { name: 'Show sidebar' }).click(); await settle(400); await shot(name); await axe(`${name} drawer`)
  await place('Packaging').click(); await settle(450)
  check(`${name}: choosing closes it and filters`, (await page.locator('.sidebar').count()) === 0 && (await st('(s) => s.filter')) === 'team:packaging')
  await page.getByRole('button', { name: 'Show sidebar' }).click(); await settle(350); await k('Escape'); await settle(400)
  check(`${name}: Escape closes it and gives focus back`, (await page.locator('.sidebar').count()) === 0 && await page.evaluate(() => /sidebar/.test(document.activeElement?.ariaLabel ?? '')))
}
await page.setViewportSize({ width: 1100, height: 820 })
for (const fold of ['vertical', 'horizontal']) {
  await setFold(page, fold); await settle(500); await page.evaluate(() => window.views.set({ drawer: true })); await settle(400)
  const b = await page.locator('.drawer').boundingBox(); check(`${fold} fold: the drawer stays on its half`, fold === 'vertical' ? b.x + b.width <= 541 : b.y + b.height <= 401, JSON.stringify(b))
  await page.evaluate(() => window.views.set({ drawer: false })); await settle(350)
}
await done()
