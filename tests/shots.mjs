// Pictures of every view at one size. node tests/shots.mjs <folder> <name> <width> <height> [dark] [touch] [book|table]
import { chromium } from '@playwright/test'
const [dir, name, w, h, ...flags] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: +w, height: +h }, colorScheme: flags.includes('dark') ? 'dark' : 'light', hasTouch: flags.includes('touch'), isMobile: flags.includes('touch') })
page.on('pageerror', (e) => console.log('ERROR', e.message))
const fold = flags.includes('book') ? 'vertical' : flags.includes('table') ? 'horizontal' : null
await page.goto('http://localhost:4322')
if (fold) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false, displayFeature: { orientation: fold, offset: (fold === 'vertical' ? w : h) / 2 - 10, maskLength: 20 } })
}
await page.goto('http://localhost:4322')
await page.waitForSelector('[data-title]')
const id = await page.evaluate(() => { const V = window.views; const i = [...V.get().items.values()].find((i) => i.title === 'Run the flicker test'); V.focusItem(i.id, false); return i.id })
for (const v of ['list', 'board', 'gantt']) {
  await page.evaluate((v) => window.views.switchView(v), v)
  await page.waitForTimeout(550)
  const spill = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('.top *, .views *, .tools *, .panel *')) { const r = el.getBoundingClientRect(); if (r.width && !el.closest('.sr, .skip') && !el.classList.contains('sr') && (r.right > innerWidth + 1 || r.left < -1)) out.push(el.className || el.tagName) }
    return out.slice(0, 5)
  })
  if (spill.length || (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))) console.log(name, v, 'spills', spill)
  await page.screenshot({ path: `${dir}/${name}-${v}.png` })
}
await page.locator(`[data-item="${id}"]`).evaluate((e) => e.click())
await page.waitForTimeout(500)
await page.screenshot({ path: `${dir}/${name}-open.png` })
await browser.close()
