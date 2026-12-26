import { expect, test } from '@playwright/test'
import type { BenchReport } from '../../src/bench/report'

const API = 'https://bike-api.yanchen.app/api/bench'

// 錄 trace 會拖慢畫面，量到的 FPS 不準
test.use({ trace: 'off' })

test('手機效能量測：完整量一次，從 API 讀回同一筆', async ({ page, request }, testInfo) => {
  const sent = page.waitForRequest((r) => r.url() === API && r.method() === 'POST')
  await page.goto('./?bench=1')
  const { id } = JSON.parse((await sent).postData()!) as BenchReport
  const stored = async () => ((await (await request.get(API)).json()) as { reports: BenchReport[] }).reports.find((r) => r.id === id)
  await expect.poll(async () => (await stored())?.runs.length, { timeout: 60_000 }).toBeGreaterThan(0)
  expect((await stored())!.complete).toBe(false)
  await expect(page.getByTestId('bench-status')).toHaveText('已送出', { timeout: 4 * 60_000 })
  await page.screenshot({ path: testInfo.outputPath('bench.png') })
  await expect(page.getByTestId('bench-id')).toContainText(id.slice(0, 8))
  const done = (await stored())!
  expect(done.complete).toBe(true)
  expect(done.automated).toBe(true)
  expect(done.runs.map((r) => r.id)).toEqual(['classic', 'high', 'medium', 'low'])
  console.log(testInfo.project.name, JSON.stringify(done))
})
