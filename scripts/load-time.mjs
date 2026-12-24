/** 量 390 手機、Fast 4G 節流、無快取：從打開網址到可以騎、到寫實街景出現的秒數與下載量。node scripts/load-time.mjs <網址> [輪數] */
import { chromium } from '@playwright/test'

const [url, rounds = '3'] = process.argv.slice(2)
/** Chrome DevTools 的 Fast 4G */
const FAST_4G = { offline: false, latency: 165, downloadThroughput: (9 * 1024 * 1024 * 0.9) / 8, uploadThroughput: (1.5 * 1024 * 1024 * 0.9) / 8 }
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] })
const wantsStreet = !url.includes('realistic=0')
for (let k = 0; k < Number(rounds); k++) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', FAST_4G)
  let bytes = 0
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength))
  const start = performance.now()
  const seconds = () => Number(((performance.now() - start) / 1000).toFixed(2))
  await page.goto(url)
  await page.getByTestId('name-input').fill('載入')
  await page.getByTestId('start-solo').click()
  await page.waitForFunction(() => window.__taipei !== undefined && document.querySelector('[data-testid="race-start"]'), null, { polling: 50 })
  const ride = seconds()
  if (wantsStreet) await page.waitForFunction(() => window.__taipei.hasObject('realistic-street'), null, { polling: 50, timeout: 60_000 })
  const street = wantsStreet ? seconds() : null
  await page.waitForTimeout(1500)
  console.log(JSON.stringify({ round: k + 1, ride, street, MB: Number((bytes / 1024 / 1024).toFixed(2)) }))
  await context.close()
}
await browser.close()
