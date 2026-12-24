// axe on every view, in both themes. node tests/access.mjs light|dark
import { chooseFile, start } from './setup.mjs'
const { page, check, done, axe, id, settle } = await start({ colorScheme: process.argv[2] ?? 'light' })
const late = await id('First batch of diffusers')
await page.evaluate((i) => window.views.focusItem(i, 'press'), late)
for (const v of ['list', 'board', 'gantt']) { await page.evaluate((v) => window.views.switchView(v), v); await settle(500); await axe(`${v} with an item open`) }
await page.getByRole('button', { name: 'What decides launch day' }).click(); await settle(100)
await page.evaluate((i) => { window.views.toggleSelect(i); window.views.undo() }, late); await settle(300); await axe('selection and a message')
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: /Things to try/ }).click(); await settle(300); await axe('the guide')
await page.keyboard.press('Escape'); await settle(300)
await page.keyboard.press('Control+k'); await settle(300); await page.keyboard.type('hinge'); await settle(150); await axe('the command menu')
await page.keyboard.press('Escape'); await settle(300)
await page.evaluate(() => window.views.switchView('list')); await settle(400)
await page.locator('#filter').click(); await page.keyboard.type('late'); await settle(300); check('suggestions are open', await page.locator('.ideas').isVisible())
// While they're open, React Aria keeps screen readers to the field and its list by hiding the rest, so only those are scanned.
await axe('filter suggestions', '#filter', '.ideas')
await page.keyboard.press('Tab'); await settle(200)
check('Tab leaves them, and lands on something that is not hidden', await page.evaluate(() => document.activeElement !== document.body && !document.activeElement.closest('[aria-hidden=true], [inert]')) && !(await page.locator('.ideas').count()))
check('and nothing stays hidden afterwards', !(await page.locator('main[aria-hidden], .sidebar[aria-hidden], header[aria-hidden]').count()))
await page.locator('#filter').focus()
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.evaluate(() => window.views.set({ dialog: 'import' })); await settle(300); await chooseFile(page); await axe('the import window')
await page.keyboard.press('Escape'); await page.evaluate(() => window.views.set({ dialog: 'versions' })); await settle(300); await axe('the version history')
await done()
