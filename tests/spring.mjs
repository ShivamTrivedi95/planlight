// How smoothly the sidebar opens and closes beside each view, at 300 and 50,000 items. Run it alone.
import { start } from './setup.mjs'
const { browser, page, settle } = await start()
const rows = []
for (const size of [300, 50_000]) {
  if (size > 300) await page.evaluate(() => window.views.openLarge())
  for (const view of ['list', 'board', 'gantt']) {
    await page.evaluate((v) => window.views.switchView(v), view); await settle(700)
    const gaps = await page.evaluate(async () => {
      const all = []
      for (let i = 0; i < 6; i++) {
        window.views.toggleSidebar()
        let last = performance.now()
        for (const end = last + 480; last < end;) { await new Promise(requestAnimationFrame); const now = performance.now(); all.push(now - last); last = now }
        await new Promise((r) => setTimeout(r, 120))
      }
      return all.sort((a, b) => a - b)
    })
    rows.push({ items: size, view, frames: gaps.length, middle: +gaps[gaps.length >> 1].toFixed(1), 'slowest 5%': +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), worst: Math.round(gaps.at(-1)) })
  }
}
console.table(rows)
await browser.close()
