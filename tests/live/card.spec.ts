import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import type { DebugRace } from '../../src/game/debug'
import { ENTRY } from '../e2e/helpers'

const LOBBY = process.env.LOBBY_URL ?? 'https://game.yanchen.app'
const GAME_ORIGIN = new URL(process.env.LIVE_URL ?? 'https://bike.yanchen.app/').origin

interface Account {
  name: string
  email: string
  password: string
}

interface Viewport {
  label: string
  width: number
  height: number
  touch: boolean
}

const DESKTOP: Viewport = { label: '1440', width: 1440, height: 900, touch: false }
const PHONE: Viewport = { label: '390', width: 390, height: 844, touch: true }

/** 既有的大廳驗收帳號；路徑由 LIVE_ACCOUNTS_FILE 指定，檔案不在 repo 內 */
function account(key: 'a' | 'b'): Account {
  const file = process.env.LIVE_ACCOUNTS_FILE ?? process.env.LOBBY_ACCOUNTS
  if (!file) throw new Error('請設定 LIVE_ACCOUNTS_FILE（大廳帳號 JSON 檔的路徑）')
  const all = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Account>
  const a = all[key]
  if (!a?.email || !a.password || !a.name) throw new Error(`帳號檔缺少 ${key} 帳號`)
  return a
}

/** 一個玩家：大廳登入的 context、從卡片開出的遊戲頁、這一頁的錯誤紀錄 */
interface Player {
  context: BrowserContext
  page: Page
  errors: string[]
}

function watch(page: Page, errors: string[]): void {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`))
  page.on('response', (r) => {
    if (r.status() >= 400 && new URL(r.url()).origin === GAME_ORIGIN) errors.push(`http ${r.status()}: ${r.url()}`)
  })
}

/** 截圖時遮住帳號欄位；暱稱欄預設帶入大廳名稱，一起遮 */
async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({
    path: info.outputPath(`${name}.png`),
    mask: [page.getByTestId('account-name'), page.getByTestId('account'), page.getByTestId('name-input')],
    maskColor: '#444',
  })
}

/** 在大廳登入，從台北狂騎卡片按「開始遊戲」，回傳新開的遊戲頁 */
async function enterFromCard(browser: Browser, who: Account, vp: Viewport, info: TestInfo, tag: string): Promise<Player> {
  const context = await browser.newContext({
    locale: 'zh-TW',
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.touch,
  })
  const lobby = await context.newPage()
  await lobby.goto(`${LOBBY}/login.html`)
  const form = lobby.locator('#form-login')
  await form.locator('input[name=email]').fill(who.email)
  await form.locator('input[name=password]').fill(who.password)
  await form.locator('button[type=submit]').click()
  await lobby.waitForURL((url) => !url.pathname.startsWith('/login'))
  await lobby.goto(`${LOBBY}/`)

  const play = lobby.locator('article.card[data-id="taipei-bike"] a.btn-play')
  await play.scrollIntoViewIfNeeded()
  const [page] = await Promise.all([context.waitForEvent('page'), play.click()])
  const errors: string[] = []
  watch(page, errors)
  await page.waitForLoadState('load')
  expect(new URL(page.url()).origin).toBe(GAME_ORIGIN)

  // 不是白屏：標題、大廳帳號、雲端存檔都出現
  await expect(page.getByTestId('start-solo')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('account-name')).toBeVisible()
  await expect(page.getByTestId('cloud-status')).toHaveText('雲端存檔已同步', { timeout: 30_000 })
  const shown = await page.getByTestId('account-name').textContent()
  expect(shown?.toUpperCase()).toContain(who.name.toUpperCase())
  await shot(page, info, `${tag}-${vp.label}-01-title-from-card`)
  await lobby.close()
  return { context, page, errors }
}

/** 正式 build 的測試掛鉤只在 ?debug=1 掛上；同一分頁同源換網址，大廳登入保留 */
async function withDebug(page: Page, nick: string): Promise<void> {
  await page.goto(new URL(ENTRY, `${GAME_ORIGIN}/`).href)
  await expect(page.getByTestId('cloud-status')).toHaveText('雲端存檔已同步', { timeout: 30_000 })
  await page.getByTestId('name-input').fill(nick)
}

async function currentRace(page: Page): Promise<DebugRace> {
  const r = await page.evaluate(() => window.__taipei!.race())
  if (!r) throw new Error('還沒有比賽')
  return r
}

async function startRace(host: Page, ai: number, pages: Page[]): Promise<void> {
  await host.getByTestId('race-ai-count').selectOption(String(ai))
  await host.getByTestId('race-start').click()
  for (const p of pages) await expect(p.getByTestId('workshop-map')).toBeVisible({ timeout: 20_000 })
  if (pages.length === 1) await host.getByTestId('race-go').click()
  for (const p of pages) await expect.poll(async () => (await currentRace(p)).view.phase, { timeout: 45_000 }).toBe('racing')
}

/** 先真的踩踏 2 秒，再依序通過每個檢查點 */
async function ride(page: Page): Promise<void> {
  await page.keyboard.down('w')
  await page.waitForTimeout(2_000)
  await page.keyboard.up('w')
  const { checkpoints } = await currentRace(page)
  for (let k = 0; k < checkpoints.length; k++) {
    const c = checkpoints[k]!
    await page.evaluate(([x, z]) => window.__taipei!.teleport(x!, z!), [c.x, c.z])
    await expect.poll(async () => (await currentRace(page)).view.cp, { timeout: 15_000 }).toBe(k + 1)
  }
}

async function noOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

function report(info: TestInfo, players: Player[]): void {
  const all = players.flatMap((p) => p.errors)
  info.annotations.push({ type: 'errors', description: String(all.length) })
  if (all.length) info.annotations.push({ type: 'error-list', description: all.join('\n') })
  expect(all, all.join('\n')).toEqual([])
}

for (const vp of [DESKTOP, PHONE]) {
  test(`[S4-1] ${vp.label} 從大廳卡片進場，單人配 2 台 AI 騎到成績表`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const p = await enterFromCard(browser, account('a'), vp, info, 'solo')
    await noOverflow(p.page)
    await withDebug(p.page, '驗收單人')
    await p.page.getByTestId('start-solo').click()
    await expect(p.page.getByTestId('clock')).toBeVisible()
    await p.page.waitForFunction(() => window.__taipei !== undefined)
    if (vp.touch) await expect(p.page.getByTestId('touch-controls')).toBeVisible()
    await expect
      .poll(() => p.page.evaluate(() => window.__taipei!.textures().every((t) => t.width > 0)), { timeout: 30_000 })
      .toBe(true)
    await p.page.waitForTimeout(3_000)
    await shot(p.page, info, `solo-${vp.label}-02-city`)

    await startRace(p.page, 2, [p.page])
    await shot(p.page, info, `solo-${vp.label}-03-racing`)
    await ride(p.page)
    const results = p.page.getByTestId('race-results')
    await expect(results).toBeVisible({ timeout: 45_000 })
    await expect(p.page.getByTestId('race-result-row')).toHaveCount(3)
    await expect(p.page.getByTestId('race-again')).toBeVisible()
    await noOverflow(p.page)
    await shot(p.page, info, `solo-${vp.label}-04-results`)
    report(info, [p])
    await p.context.close()
  })
}

test('[S4-2] 兩個大廳帳號從卡片進場（桌機房主＋手機來賓），同一局連線比賽，兩邊成績表一致', async ({ browser }, info) => {
  test.setTimeout(300_000)
  const host = await enterFromCard(browser, account('a'), DESKTOP, info, 'online-host')
  const guest = await enterFromCard(browser, account('b'), PHONE, info, 'online-guest')

  await withDebug(host.page, '驗收甲')
  await host.page.getByTestId('create-room').click()
  await expect(host.page.getByTestId('room-code')).toHaveText(/^[A-Z2-9]{4}$/, { timeout: 30_000 })
  await host.page.waitForFunction(() => window.__taipei !== undefined)
  const code = await host.page.getByTestId('room-code').innerText()

  await withDebug(guest.page, '驗收乙')
  await guest.page.getByTestId('room-code-input').fill(code)
  await guest.page.getByTestId('join-room').click()
  await expect(guest.page.getByTestId('room-code')).toHaveText(code, { timeout: 30_000 })
  await guest.page.waitForFunction(() => window.__taipei !== undefined)
  await expect(host.page.getByTestId('room-player')).toHaveCount(2, { timeout: 30_000 })

  await startRace(host.page, 1, [host.page, guest.page])
  await shot(host.page, info, 'online-host-1440-02-racing')
  await shot(guest.page, info, 'online-guest-390-02-racing')

  await ride(host.page)
  await ride(guest.page)
  const rows = (p: Page) => p.getByTestId('race-result-row').allInnerTexts()
  await expect
    .poll(async () => {
      const [h, g] = await Promise.all([rows(host.page), rows(guest.page)])
      return h.length === 3 && h.join('\n') === g.join('\n')
    }, { timeout: 60_000 })
    .toBe(true)
  const final = await rows(host.page)
  expect(final.join('\n')).toContain('驗收甲')
  expect(final.join('\n')).toContain('驗收乙')
  await shot(host.page, info, 'online-host-1440-03-results')
  await shot(guest.page, info, 'online-guest-390-03-results')
  report(info, [host, guest])
  await host.context.close()
  await guest.context.close()
})
