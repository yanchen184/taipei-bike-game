/** 拍四個固定鏡頭：node scripts/shots.mjs <網址> <輸出資料夾> <檔名前綴> [off|high|medium|low] */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const [url, out, prefix, tier = 'high'] = process.argv.slice(2)
const SIZES = [[1440, 900], [390, 844]]
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] })

/** 起點、商店街、轉角、終點；回傳 [名稱, x, z, 車頭方向] */
function spots(race) {
  const { nodes, grid } = race
  const turn = nodes.findIndex((n, k) => k > 0 && k < nodes.length - 1 && Math.abs((n.x - nodes[k - 1].x) * (nodes[k + 1].z - n.z) - (n.z - nodes[k - 1].z) * (nodes[k + 1].x - n.x)) > 1)
  const toward = (a, b, back) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const [dx, dz] = [(b.x - a.x) / len, (b.z - a.z) / len]
    return [b.x - dx * back - dz * 4.1, b.z - dz * back + dx * 4.1, Math.atan2(dx, dz)]
  }
  return [
    ['start', grid[0].pos.x, grid[0].pos.z, grid[0].heading],
    ['shops', 184, 84 + 4.1, Math.PI / 2],
    ['corner', ...toward(nodes[turn - 1], nodes[turn], 16)],
    ['finish', ...toward(nodes.at(-2), nodes.at(-1), 26)],
  ]
}

await Promise.all(SIZES.map(async ([width, height]) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1, hasTouch: width < 600, isMobile: width < 600 })
  const page = await context.newPage()
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  page.on('console', (m) => m.type() === "error" && !/CORS|ERR_FAILED/.test(m.text()) && console.error(m.text()))
  await page.addInitScript((setting) => {
    if (setting !== 'off') localStorage.setItem('taipei-bike-quality', JSON.stringify({ setting }))
    window.__draw = { calls: 0, tris: 0, last: null }
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const original = WebGL2RenderingContext.prototype[name]
      WebGL2RenderingContext.prototype[name] = function (...a) {
        const count = name.startsWith('drawArrays') ? a[2] : a[1]
        const instances = name.endsWith('Instanced') ? a[4] ?? a[3] : 1
        window.__draw.calls++
        window.__draw.tris += (count / 3) * instances
        return original.apply(this, a)
      }
    }
    const tick = () => {
      window.__draw.last = { calls: window.__draw.calls, tris: Math.round(window.__draw.tris) }
      window.__draw.calls = window.__draw.tris = 0
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, tier)
  await page.goto(`${url}?debug=1${tier === 'off' ? '&realistic=0' : '&realistic=1'}`)
  await page.getByTestId('name-input').fill('街景')
  await page.getByTestId('start-solo').click()
  if (tier !== 'off') await page.waitForFunction(() => window.__taipei?.hasObject('realistic-street'), null, { timeout: 30_000 })
  await page.getByTestId('race-start').click()
  await page.getByTestId('race-go').click()
  await page.waitForFunction(() => window.__taipei.race()?.view.phase === 'racing', null, { timeout: 40_000 })
  const race = await page.evaluate(() => window.__taipei.race())
  for (const [name, x, z, heading] of spots(race)) {
    await page.evaluate(([px, pz, h]) => {
      window.__taipei.setTime(0)
      window.__taipei.teleport(px, pz, h)
    }, [x, z, heading])
    await page.waitForTimeout(1200)
    await page.evaluate(([px, pz, h]) => window.__taipei.teleport(px, pz, h), [x, z, heading])
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${out}/${prefix}-${width}-${name}.png` })
    if (width < 600) console.log(tier, name, JSON.stringify(await page.evaluate(() => window.__draw.last)))
  }
  await context.close()
}))
await browser.close()
