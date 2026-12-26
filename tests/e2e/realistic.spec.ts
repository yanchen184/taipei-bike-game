import { expect, test, type Page } from '@playwright/test'
import { ENTRY, createRoom, startSolo } from './helpers'

function trackAssets(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (r) => {
    // dev server 上帶 ?import 的是只有網址的 JS 模組，不是素材本身
    if (r.url().includes('assets/realistic/') && !r.url().includes('?import')) urls.push(r.url())
  })
  return urls
}

function streetReady(page: Page): Promise<unknown> {
  return page.waitForFunction(() => window.__taipei?.hasObject('realistic-street'), null, { timeout: 30_000 })
}

test.describe('寫實街景', () => {
  test('網址帶 realistic=0 時不下載素材，畫面是原本的街景', async ({ page }) => {
    const assets = trackAssets(page)
    await page.goto('./?debug=1&realistic=0')
    await page.getByTestId('name-input').fill('測試員')
    await page.getByTestId('start-solo').click()
    await page.waitForFunction(() => window.__taipei !== undefined)
    await page.waitForTimeout(2000)
    expect(assets).toEqual([])
    expect(await page.evaluate(() => window.__taipei!.hasObject('realistic-street'))).toBe(false)
  })

  test('單人模式預設是寫實街景，標題頁不下載素材', async ({ page }) => {
    const assets = trackAssets(page)
    await page.goto(ENTRY)
    await expect(page.getByTestId('realistic-toggle')).toBeChecked()
    expect(assets).toEqual([])
    await page.getByTestId('name-input').fill('測試員')
    await page.getByTestId('start-solo').click()
    await streetReady(page)
    expect(await page.evaluate(() => window.__taipei!.hasObject('realistic-sky'))).toBe(true)
    expect(assets.length).toBeGreaterThan(0)
  })

  test('換上街景之後，陰影一直跟著玩家', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('taipei-bike-quality', JSON.stringify({ setting: 'high' })))
    await startSolo(page)
    await streetReady(page)
    // 預熱用的場景在換上 1 秒後才拆掉
    await page.waitForTimeout(2000)
    for (const [x, z] of [[184, 88.1], [400, 88.1]] as const) {
      expect(await page.evaluate(([px, pz]) => window.__taipei!.shadowAt(px, pz), [x, z] as const)).toBe(false)
      await page.evaluate(([px, pz]) => window.__taipei!.teleport(px, pz, 0), [x, z] as const)
      await expect.poll(() => page.evaluate(([px, pz]) => window.__taipei!.shadowAt(px, pz), [x, z] as const)).toBe(true)
    }
  })

  test('連線房間也是寫實街景', async ({ page }) => {
    await createRoom(page, '房主')
    await streetReady(page)
  })

  test('手動選的畫質重新整理後還在，低畫質不下載法線貼圖', async ({ page }) => {
    await page.goto(ENTRY)
    await page.getByTestId('quality-select').selectOption('low')
    await page.reload()
    await expect(page.getByTestId('quality-select')).toHaveValue('low')
    const assets = trackAssets(page)
    await startSolo(page)
    await streetReady(page)
    expect(assets.filter((u) => u.includes('-normal'))).toEqual([])
  })
})
