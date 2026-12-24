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
  const axe = async (name) => {
    const { violations } = await new AxeBuilder({ page }).analyze()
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
