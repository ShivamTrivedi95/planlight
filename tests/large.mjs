// How the list holds up with 50,000 items. Run it alone: node tests/large.mjs
import { start } from './setup.mjs'
const { page, browser } = await start()
const out = await page.evaluate(async () => {
  const V = window.views
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const rows = {}
  /** The longest the page is busy, from the action until the result is painted. Middle and worst of five. */
  const time = async (name, run, times = 5) => {
    const all = []
    for (let n = 0; n < times; n++) { await frame(); await wait(60); const t = performance.now(); await run(n); await frame(); all.push(performance.now() - t) }
    all.sort((a, b) => a - b)
    rows[name] = { middle: Math.round(all[times >> 1]), worst: Math.round(all.at(-1)) }
  }
  await time('open 50,000 items', () => V.openLarge(), 1)
  await wait(600)
  const ids = [...V.get().items.keys()]
  const words = ['d', 'di', 'dif', 'diffuser', 'owner:kofi']
  await time('type in the filter', (n) => V.setFilter(words[n]))
  V.setFilter('')
  const sorts = ['title', 'date', 'priority', 'owner', 'manual']
  await time('sort', (n) => V.sortBy(sorts[n]))
  const by = ['stream', 'owner', 'status', 'stream', 'status']
  await time('group', (n) => V.arrange({ group: by[n] }))
  await time('move to the next item', (n) => V.focusItem(V.shown().groups[0].items[n].id, false))
  await time('change one status', (n) => V.setField([ids[n + 5]], 'status', n % 2 ? 'done' : 'review'))
  await time('undo', () => V.undo())
  const many = V.shown().groups[0].items.slice(0, 1000).map((i) => i.id)
  await time('change 1,000 owners', (n) => V.setField(many, 'owner', n % 2 ? 'Maya' : 'Kofi'))
  await time('switch to the board and back', async () => { V.switchView('board'); await frame(); V.switchView('list') })
  // Scrolling: a steady fast scroll, every frame counted.
  const el = document.querySelector('.list'), gaps = []
  let last = performance.now()
  for (let n = 0; n < 240; n++) { el.scrollTop += 300; await new Promise(requestAnimationFrame); const t = performance.now(); gaps.push(t - last); last = t }
  gaps.shift(); gaps.sort((a, b) => a - b)
  rows['scroll, ms per frame'] = { middle: +gaps[gaps.length >> 1].toFixed(1), worst: Math.round(gaps.at(-1)) }
  return { rows, over: gaps.filter((g) => g > 20).length, nodes: document.querySelectorAll('*').length, items: V.get().items.size }
})
console.log(out.items, 'items,', out.nodes, 'elements,', out.over, 'of 239 scroll frames over 20 ms')
console.table(out.rows)
await browser.close()
