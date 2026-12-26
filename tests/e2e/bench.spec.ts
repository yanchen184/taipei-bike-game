import { expect, test, type Page } from '@playwright/test'
import type { BenchReport } from '../../src/bench/report'
import { handleBenchRequest } from '../../worker/src/bench'

const API = 'http://api.test/api/bench'

/** 用真正的伺服器程式回應，資料存在記憶體；down 為 true 時模擬斷線 */
async function fakeApi(page: Page) {
  const stored = new Map<string, unknown>()
  const storage = {
    get: <T>(key: string) => Promise.resolve(stored.get(key) as T | undefined),
    put: <T>(key: string, value: T) => Promise.resolve(void stored.set(key, value)),
  }
  const api = { down: false, reports: () => (stored.get('reports') ?? []) as BenchReport[] }
  await page.route(`${API}*`, async (route) => {
    if (api.down) return route.abort('internetdisconnected')
    const response = await handleBenchRequest(new Request(route.request().url(), { method: route.request().method(), body: route.request().postData() }), storage)
    await route.fulfill({ status: response.status, headers: { 'access-control-allow-origin': '*' }, body: await response.text() })
  })
  return api
}

test.describe('手機效能量測', () => {
  test.setTimeout(120_000)

  test('一打開就傳回一筆，每量完一段更新，最後顯示已送出', async ({ page }) => {
    const api = await fakeApi(page)
    await page.goto('./?bench=1&lap=1')
    await expect.poll(() => api.reports().length).toBe(1)
    expect(api.reports()[0]).toMatchObject({ runs: [], complete: false })
    await expect.poll(() => api.reports()[0]!.runs.length, { timeout: 30_000 }).toBe(1)
    expect(api.reports()[0]!.complete).toBe(false)
    await expect(page.getByTestId('bench-status')).toHaveText('已送出', { timeout: 90_000 })
    expect(api.reports()).toHaveLength(1)
    expect(api.reports()[0]).toMatchObject({ complete: true, skipped: [] })
    expect(api.reports()[0]!.runs.map((r) => r.id)).toEqual(['classic', 'high', 'medium', 'low'])
  })

  test('3D 繪圖被中斷的那段跳過並附原因，其餘照量；送不出去時顯示原因，恢復後可再送', async ({ page }) => {
    const api = await fakeApi(page)
    await page.goto('./?bench=1&lap=1')
    await expect(page.getByTestId('bench-progress')).toContainText('2／4', { timeout: 30_000 })
    await page.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
    await expect(page.getByTestId('bench-progress')).toContainText('3／4')
    api.down = true
    await expect(page.getByTestId('bench-status')).toHaveText('送出失敗', { timeout: 90_000 })
    await expect(page.getByTestId('bench-reason')).toContainText('連不到伺服器')
    expect(api.reports()[0]).toMatchObject({ complete: false, skipped: [{ id: 'high' }] })
    api.down = false
    await page.getByRole('button', { name: '再送一次' }).click()
    await expect(page.getByTestId('bench-status')).toHaveText('已送出')
    expect(api.reports()[0]!.runs.map((r) => r.id)).toEqual(['classic', 'medium', 'low'])
    expect(api.reports()[0]).toMatchObject({ complete: true, skipped: [{ id: 'high', reason: expect.stringContaining('WebGL') }] })
  })
})
