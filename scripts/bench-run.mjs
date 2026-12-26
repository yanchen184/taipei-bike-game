/** 用無頭 chromium 跑 ?bench=1，印出量測結果：node scripts/bench-run.mjs <網址> [CPU 降速倍數] [輪數] */
import { chromium, devices } from '@playwright/test'

const [url, cpu = '1', rounds = '1'] = process.argv.slice(2)
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
for (let k = 0; k < Number(rounds); k++) {
  const context = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  let report = null
  await page.route('**/api/bench*', async (route) => {
    report = route.request().postDataJSON() ?? report
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { ok: true, reports: [report] } })
  })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) })
  await page.goto(url)
  await page.getByText('已送出', { exact: true }).waitFor({ timeout: 5 * 60_000 })
  console.log(JSON.stringify({ round: k + 1, renderer: report.device.renderer, runs: report.runs.map((r) => [r.id, r.median, r.low1]) }))
  await context.close()
}
await browser.close()
