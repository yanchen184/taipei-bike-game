import { defineConfig, devices } from '@playwright/test'

const PORT = 5185

/** 無頭 chromium 預設用軟體繪圖，寫實街景要用顯示卡才跑得動 */
const GPU = { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] }

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: 'node_modules/.tmp/playwright-results.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: GPU } }],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    env: { VITE_USE_EMULATOR: 'true', VITE_LOBBY_ORIGIN: 'http://lobby.test', VITE_SAVE_API_ORIGIN: 'http://api.test' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
