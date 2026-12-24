import { chromium } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

export async function start(options = {}, fold) {
  const browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  const errors = []
  let failed = 0
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:4322')
  if (fold) await setFold(page, fold)
  await page.waitForSelector('[data-title]')
  const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, detail) }
  const done = async () => {
    check('no page errors', !errors.length, errors.slice(0, 3).join(' | '))
    await browser.close()
    process.exit(failed ? 1 : 0)
  }
  const axe = async (name, ...only) => {
    const scan = new AxeBuilder({ page })
    const { violations } = await only.reduce((s, x) => s.include(x), scan).analyze()
    check(`axe: ${name}`, !violations.length, violations.map((v) => `\n     ${v.id} ×${v.nodes.length}: ${v.nodes[0].target} ${v.nodes[0].failureSummary?.split('\n')[1]?.trim()}`).join(''))
  }
  const id = (title) => page.evaluate((t) => [...window.views.get().items.values()].find((i) => i.title === t).id, title)
  const st = (f) => page.evaluate(`(${f})(window.views.get(), window.views)`)
  const settle = (ms = 420) => page.waitForTimeout(ms)
  return { browser, page, check, done, axe, id, st, settle }
}
export async function setFold(page, orientation) {
  const { width, height } = page.viewportSize()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false, displayFeature: { orientation, offset: (orientation === 'vertical' ? width : height) / 2 - 10, maskLength: 20 } })
  return cdp
}

/** A small, untidy file in the open import window: a row without a name, a status nobody knows, a date that isn't one. */
export async function chooseFile(page) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a file' }).click()])
  await chooser.setFiles({ name: 'Office move.csv', mimeType: 'text/csv', buffer: Buffer.from('Task,Assignee,State,Start,Due,ID,Predecessors\nPack the desks,Ann Lee,Finished,04/01/2027,08/01/2027,1,\n,Bob,,,,2,\nBook the van,Raj Patel,Weird,soon,,3,1\nMove,Ann Lee,In progress,11/02/2027,12/02/2027,4,3\n') })
  await page.waitForTimeout(300)
}
