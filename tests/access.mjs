// axe on every view, in both themes. node tests/access.mjs light|dark
import { start } from './setup.mjs'
const { page, done, axe, id, settle } = await start({ colorScheme: process.argv[2] ?? 'light' })
const late = await id('First batch of diffusers')
await page.evaluate((i) => window.views.focusItem(i, 'press'), late)
for (const v of ['list', 'board', 'gantt']) { await page.evaluate((v) => window.views.switchView(v), v); await settle(500); await axe(`${v} with an item open`) }
await page.getByRole('button', { name: 'What decides launch day' }).click(); await settle(100)
await page.evaluate((i) => { window.views.toggleSelect(i); window.views.undo() }, late); await settle(300); await axe('selection and a message')
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: /What to test/ }).click(); await settle(300); await axe('the guide')
await done()
