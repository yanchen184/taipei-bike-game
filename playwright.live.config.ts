import { defineConfig, devices } from '@playwright/test'

const LIVE_URL = process.env.LIVE_URL ?? 'https://bike.yanchen.app/'

/** 無頭 chromium 預設用軟體繪圖，寫實街景要用顯示卡才跑得動 */
const GPU = { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] }

export default defineConfig({
  testDir: 'tests/live',
  fullyParallel: false,
  workers: 1,
  timeout: 10 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['json', { outputFile: 'node_modules/.tmp/playwright-live-results.json' }]],
  use: {
    baseURL: LIVE_URL.endsWith('/') ? LIVE_URL : `${LIVE_URL}/`,
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: GPU } },
    { name: 'firefox', testMatch: /(bench|card|realistic)\.spec\.ts/, use: { ...devices['Desktop Firefox'] } },
    { name: 'mobile', testMatch: /(bench|realistic)\.spec\.ts/, use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: { width: 390, height: 844 }, launchOptions: GPU } },
    { name: 'iphone', testMatch: /bench\.spec\.ts/, use: { ...devices['iPhone 13'] } },
    { name: 'webkit', testMatch: /(card|realistic)\.spec\.ts/, use: { ...devices['Desktop Safari'] } },
  ],
})
