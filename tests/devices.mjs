// Fingers, folds and sizes. node tests/devices.mjs touch|fold|sizes
import { writeFileSync } from 'node:fs'
import { setFold, start } from './setup.mjs'
const which = process.argv[2]
if (which === 'touch') {
  const { page, check, done, axe, id, st, settle } = await start({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const hold = async (from, to) => { await touch('touchStart', ...from); await settle(480); for (let i = 1; i <= 8; i++) { await touch('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await settle(25) } await settle(80); await touch('touchEnd'); await settle(450) }
  const mid = async (l) => { const b = await l.boundingBox(); return [b.x + Math.min(b.width / 2, 120), b.y + b.height / 2] }
  const late = await id('First batch of diffusers'), drop = await id('Run the drop test')
  await axe('phone list')
  const at = await mid(page.locator(`[data-item="${drop}"]`))
  await touch('touchStart', ...at); await settle(480); await touch('touchEnd'); await settle(200)
  check('holding a row selects it, without opening it', (await st('(s) => s.selected.size')) === 1 && !(await st('(s) => s.open')))
  await axe('phone with a selection')
  await page.evaluate(() => window.views.set({ selected: new Set() }))
  await page.locator(`[data-item="${drop}"]`).tap(); await settle(500)
  check('a tap opens a sheet', await page.locator('.sheet').isVisible()); await axe('phone sheet')
  await page.getByRole('button', { name: 'Close item' }).tap(); await settle(500)
  await page.getByRole('radio', { name: 'Board' }).tap(); await settle(500); await axe('phone board')
  const c = await mid(page.locator(`[data-item="${drop}"]`))
  await hold(c, [c[0], c[1] + 170])
  check('hold and drag moves a card down', await st(`(s, v) => v.shown().groups[0].items.findIndex((i) => i.id === ${drop}) > 2`))
  await page.evaluate((i) => window.views.focusItem(i, false), late); await settle(200)
  await page.getByRole('radio', { name: 'Gantt' }).tap(); await settle(500); await axe('phone Gantt')
  const was = await st(`(s) => s.items.get(${late}).start`)
  const b = await page.locator(`[data-item="${late}"] .bar`).boundingBox(); const y = b.y + b.height / 2, x = Math.max(b.x + 30, 120)
  await hold([x, y], [x + 112, y])
  check('hold and drag moves a bar', (await st(`(s) => s.items.get(${late}).start`)) > was, `by ${(await st(`(s) => s.items.get(${late}).start`)) - was}`)
  const top = () => page.locator('.gantt').evaluate((e) => e.scrollTop), t0 = await top(), s0 = await st(`(s) => s.past.length`)
  await touch('touchStart', 200, 500); for (let i = 1; i <= 6; i++) { await touch('touchMove', 200, 500 - i * 30); await settle(16) } await touch('touchEnd'); await settle(400)
  check('a swipe still scrolls', (await top()) > t0 && (await st('(s) => s.past.length')) === s0)
  const small = await page.evaluate(() => [...document.querySelectorAll('.top button, .views button, .tools button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.width < 43.5 || r.height < 43.5) && !b.closest('.filter') }).map((b) => b.textContent || b.ariaLabel))
  check('buttons are at least 44 px', !small.length, small.join(', '))
  await done()
}
if (which === 'fold') {
  const { page, check, done, axe, id, st, settle } = await start({ viewport: { width: 1100, height: 820 }, colorScheme: 'dark' })
  const late = await id('First batch of diffusers')
  // Playwright's own screenshot clears the emulated hinge, so Chrome is asked directly.
  const shot = async (n, fold = 'vertical') => { if (!process.argv[3]) return; const cdp = await setFold(page, fold); await settle(300); const { data } = await cdp.send('Page.captureScreenshot'); writeFileSync(`${process.argv[3]}/${n}.png`, Buffer.from(data, 'base64')) }
  await page.evaluate((i) => window.views.focusItem(i, 'press'), late)
  await setFold(page, 'vertical'); await settle(500)
  check('unfolding while open is noticed', (await page.evaluate(() => document.documentElement.dataset.fold)) === 'book')
  for (const v of ['list', 'board', 'gantt']) {
    await page.evaluate((v) => window.views.switchView(v), v); await settle(500)
    const [app, second] = [await page.locator('.app').boundingBox(), await page.locator('.second').boundingBox()]
    check(`${v}: nothing crosses the fold`, app.x + app.width <= 541 && second.x >= 559, `${app.x + app.width} | ${second.x}`)
    check(`${v}: the item stays open beside it`, await page.locator('.second .panel textarea').isVisible())
    await shot(`fold-${v}`)
  }
  const seen = () => page.locator(`[data-item="${late}"]`).evaluate((e) => { const r = e.getBoundingClientRect(), b = e.closest('[data-sy]').getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom + 1 })
  check('unfolding keeps your item on screen', await seen())
  await axe('book fold'); await page.evaluate(() => window.views.set({ open: false })); await settle(100); await shot('fold-overview')
  check('with nothing open, the other half shows what is late', /Launch on/.test(await page.locator('.second').innerText()))
  await setFold(page, 'horizontal'); await settle(500); await shot('fold-table', 'horizontal')
  const app = await page.locator('.app').boundingBox(); check('table fold: views on the top half', app.height <= 401 && (await page.locator('.second').boundingBox()).y >= 419)
  check('and turning it round does too', await seen())
  await done()
}
if (which === 'sizes') {
  const { page, check, done, settle } = await start()
  await settle(1000) // Let the page finish starting: a resize during that waits its turn.
  const bad = []
  const sizes = [[320, 568], [344, 882], [360, 740], [390, 844], [430, 932], [568, 320], [600, 960], [673, 841], [712, 1138], [768, 1024], [820, 1180], [844, 390], [1024, 768], [1180, 820], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const v of ['list', 'board', 'gantt']) {
      await page.evaluate((v) => window.views.switchView(v), v); await settle(130)
      const wrong = await page.evaluate(() => {
        const out = []
        for (const el of document.querySelectorAll('.top button, .top input, .views button, .tools button, h1')) { const r = el.getBoundingClientRect(); if (r.width && !el.closest('.skip') && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1)) out.push(el.textContent || el.ariaLabel) }
        const tops = [...document.querySelectorAll('.top > *, .end > *')].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width)
        for (const [a, p] of tops) for (const [b, q] of tops) if (a !== b && a.parentElement === b.parentElement && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`${a.className} over ${b.className}`)
        const stage = document.getElementById('stage').getBoundingClientRect(); if (stage.height < 120) out.push(`stage only ${Math.round(stage.height)} tall`)
        if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways')
        return [...new Set(out)]
      })
      if (wrong.length) bad.push(`${width}×${height} ${v}: ${wrong.slice(0, 3).join('; ')}`)
    }
  }
  check(`${sizes.length} sizes, three views each`, !bad.length, '\n  ' + bad.join('\n  '))
  await done()
}
