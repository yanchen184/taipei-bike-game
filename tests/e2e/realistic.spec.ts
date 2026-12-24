import { expect, test, type Page } from '@playwright/test'
import { ENTRY, startSolo } from './helpers'

function trackAssets(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('assets/realistic/')) urls.push(r.url())
  })
  return urls
}

test.describe('寫實街景試做', () => {
  test('沒開開關時不下載素材，畫面維持原本的街景', async ({ page }) => {
    const assets = trackAssets(page)
    await startSolo(page)
    await page.waitForTimeout(2000)
    expect(assets).toEqual([])
    expect(await page.evaluate(() => window.__taipei!.hasObject('realistic-street'))).toBe(false)
  })

  test('標題頁勾選後，單人模式換成寫實街景', async ({ page }) => {
    const assets = trackAssets(page)
    await page.goto(ENTRY)
    await page.getByTestId('realistic-toggle').check()
    expect(assets).toEqual([])
    await page.getByTestId('name-input').fill('測試員')
    await page.getByTestId('start-solo').click()
    await page.waitForFunction(() => window.__taipei?.hasObject('realistic-street'), null, { timeout: 30_000 })
    expect(await page.evaluate(() => window.__taipei!.hasObject('realistic-sky'))).toBe(true)
    expect(assets.length).toBeGreaterThan(0)
  })

  test('連線房間不套用寫實街景', async ({ page }) => {
    const assets = trackAssets(page)
    await page.goto('./?debug=1&realistic=1')
    await page.getByTestId('name-input').fill('房主')
    await page.getByTestId('create-room').click()
    await expect(page.getByTestId('room-code')).toHaveText(/^[A-Z2-9]{4}$/)
    await page.waitForTimeout(2000)
    expect(assets).toEqual([])
  })
})
