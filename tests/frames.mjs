// Frame times and blocking per switch, on the built version.
import { chromium } from '@playwright/test'
const url = process.argv[2] ?? 'http://localhost:4322'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } })
await page.goto(url)
await page.waitForSelector('[data-item]')
const out = await page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const V = window.views
  V.focusItem([...V.get().items.values()].find((i) => i.title === 'Run the flicker test').id, false)
  await wait(300)
  const rows = []
  for (let n = 0; n < 4; n++)
    for (const v of ['board', 'gantt', 'list']) {
      const frames = []
      let on = true, last = performance.now()
      const f = () => { const t = performance.now(); frames.push(t - last); last = t; if (on) requestAnimationFrame(f) }
      requestAnimationFrame(f)
      await wait(60)
      frames.length = 0
      const t = performance.now()
      V.switchView(v)
      const sync = performance.now() - t
      await wait(420)
      on = false
      const o = [...frames].sort((a, b) => b - a)
      rows.push({ round: n, view: v, scriptMs: +sync.toFixed(1), firstFrame: +o[0].toFixed(0), nextWorst: +(o[1] ?? 0).toFixed(0), frames: frames.length, moving: V.lastTravel.items })
    }
  return { rows, stuck: document.querySelectorAll('.travel,[data-flying]').length, nodes: document.querySelectorAll('*').length }
})
console.table(out.rows)
console.log('left behind:', out.stuck, 'elements:', out.nodes)
await browser.close()
