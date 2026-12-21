import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import type { DebugRace } from '../../src/game/debug'
import { startSolo } from '../e2e/helpers'

const OUT = 'docs/images/pixel-match'
/** 目標稿是 Codex 生的圖，框是用 tmp 腳本從圖上偵測暗色／白色面板量出來再縮到視窗尺寸，誤差比 HTML 目標稿大 */
const TOLERANCE = 24

interface Box {
  x: number
  y: number
  w: number
  h: number
}

type Parts = Record<string, { sel: string; want: Box }>

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

const RACE: Record<'390' | '1440', Parts> = {
  '390': {
    clock: { sel: 'div:has(> [data-testid=clock])', want: b(14, 11, 126, 69) },
    quit: { sel: '[data-testid=race-quit]', want: b(262, 13, 118, 43) },
    info: { sel: 'div:has(> [data-testid=race-cp])', want: b(12, 98, 366, 38) },
    nav: { sel: '[data-testid=race-turn]', want: b(60, 152, 269, 48) },
    reset: { sel: '[data-testid=touch-reset]', want: b(314, 262, 61, 62) },
    camera: { sel: '[data-testid=touch-camera]', want: b(314, 334, 61, 62) },
    menu: { sel: '[data-testid=touch-menu]', want: b(314, 407, 61, 62) },
    stamina: { sel: '[data-testid=stamina]', want: b(224, 518, 154, 50) },
    speed: { sel: '[data-testid=speed]', want: b(239, 578, 139, 66) },
    minimap: { sel: '[data-testid=race-minimap]', want: b(207, 656, 171, 160) },
  },
  '1440': {
    clock: { sel: 'div:has(> [data-testid=clock])', want: b(20, 16, 203, 102) },
    info: { sel: 'div:has(> [data-testid=race-cp])', want: b(469, 18, 503, 52) },
    nav: { sel: '[data-testid=race-turn]', want: b(579, 80, 281, 45) },
    quit: { sel: '[data-testid=race-quit]', want: b(24, 790, 152, 46) },
    stamina: { sel: '[data-testid=stamina]', want: b(963, 640, 229, 74) },
    speed: { sel: '[data-testid=speed]', want: b(963, 729, 229, 80) },
    minimap: { sel: '[data-testid=race-minimap]', want: b(1208, 606, 207, 205) },
    controls: { sel: '[data-testid=controls]', want: b(295, 845, 850, 35) },
  },
}

const RESULTS: Record<'390' | '1440', Parts> = {
  '390': {
    card: { sel: '[data-testid=race-results]', want: b(18, 195, 354, 339) },
    back: { sel: '[data-testid=race-back]', want: b(32, 474, 160, 45) },
    again: { sel: '[data-testid=race-again]', want: b(199, 474, 160, 45) },
  },
  '1440': {
    card: { sel: '[data-testid=race-results]', want: b(461, 272, 518, 363) },
    back: { sel: '[data-testid=race-back]', want: b(543, 570, 165, 47) },
    again: { sel: '[data-testid=race-again]', want: b(730, 570, 169, 47) },
  },
}

/** 同一畫面上不該互相蓋住的面板 */
const NO_OVERLAP: Record<'race' | 'results', string[]> = {
  race: ['clock', 'quit', 'info', 'nav', 'reset', 'camera', 'menu', 'stamina', 'speed', 'minimap', 'controls'],
  results: ['back', 'again'],
}

const VIEWPORTS = [
  { label: '390', width: 390, height: 844, touch: true },
  { label: '1440', width: 1440, height: 900, touch: false },
] as const

function measure(page: Page, parts: Parts): Promise<Record<string, Box>> {
  const sel = Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, p.sel]))
  return page.evaluate((s) => {
    const out: Record<string, Box> = {}
    for (const [key, q] of Object.entries(s)) {
      const el = document.querySelector(q)
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0) continue
      out[key] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
    }
    return out
  }, sel)
}

function overlaps(a: Box, c: Box): boolean {
  return a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h
}

function inside(a: Box, vw: number, vh: number): boolean {
  return a.x >= 0 && a.y >= 0 && a.x + a.w <= vw && a.y + a.h <= vh
}

interface Report {
  rows: string[]
  problems: string[]
}

function compare(parts: Parts, got: Record<string, Box>, screen: 'race' | 'results', vw: number, vh: number): Report {
  const rows: string[] = []
  const problems: string[] = []
  for (const [key, { want }] of Object.entries(parts)) {
    const g = got[key]
    if (!g) {
      problems.push(`${key} 不存在`)
      rows.push(`| ${key} | ${want.x},${want.y} ${want.w}×${want.h} | 不存在 | — | ❌ |`)
      continue
    }
    if (!inside(g, vw, vh)) problems.push(`${key} 超出畫面`)
    const d = { x: g.x - want.x, y: g.y - want.y, w: g.w - want.w, h: g.h - want.h }
    const ok = Object.values(d).every((v) => Math.abs(v) <= TOLERANCE)
    rows.push(`| ${key} | ${want.x},${want.y} ${want.w}×${want.h} | ${g.x},${g.y} ${g.w}×${g.h} | ${d.x},${d.y} ${d.w}×${d.h} | ${ok ? '✅' : '⚠️'} |`)
  }
  const keys = NO_OVERLAP[screen].filter((k) => got[k])
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++) if (overlaps(got[keys[i]!]!, got[keys[j]!]!)) problems.push(`${keys[i]} 與 ${keys[j]} 重疊`)
  return { rows, problems }
}

function writeDiff(label: string, screen: 'race' | 'results', title: string, r: Report): void {
  writeFileSync(
    `${OUT}/diff-${label}-${screen}.md`,
    [
      `# ${title} ${label}：目標稿 vs 實作`,
      '',
      `目標稿是 Codex 生的圖（target-${label}-${screen}.png），框從圖上偵測面板邊緣量得，縮放到 ${label} 寬的視窗。`,
      `位置與尺寸差在 ±${TOLERANCE} px 內標 ✅，超過標 ⚠️。測試只在元件不存在、超出畫面或互相重疊時失敗。`,
      '',
      '| 元素 | 目標（x,y 寬×高） | 實作 | 差 | 結果 |',
      '|---|---|---|---|---|',
      ...r.rows,
      '',
      r.problems.length ? `結構問題：${r.problems.join('、')}` : '結構問題：無',
      '',
    ].join('\n'),
  )
}

/** 目標稿｜改前｜改後；沒有 before-*.png 的畫面只排目標稿與實作 */
async function sideBySide(browser: Browser, label: string, screen: string, width: number, height: number): Promise<void> {
  const before = `${OUT}/before-${label}-${screen}.png`
  const panels: [string, string][] = [
    ['目標稿', `${OUT}/target-${label}-${screen}.png`],
    ...(existsSync(before) ? ([['改前', before]] as [string, string][]) : []),
    [existsSync(before) ? '改後' : '實作', `${OUT}/actual-${label}-${screen}.png`],
  ]
  const page = await browser.newPage({ viewport: { width: (width + 24) * panels.length - 24, height: height + 40 } })
  const img = (file: string) => `data:image/png;base64,${readFileSync(file).toString('base64')}`
  const figure = ([caption, file]: [string, string]) =>
    `<figure style="margin:0"><figcaption style="height:40px;line-height:40px">${caption}</figcaption><img style="width:${width}px;height:${height}px;object-fit:fill" src="${img(file)}"></figure>`
  await page.setContent(`<body style="margin:0;display:flex;gap:24px;font:14px sans-serif;background:#fff">${panels.map(figure).join('')}</body>`)
  await page.screenshot({ path: `${OUT}/compare-${label}-${screen}.png` })
  await page.close()
}

function race(page: Page): Promise<DebugRace | null> {
  return page.evaluate(() => window.__taipei!.race())
}

for (const vp of VIEWPORTS) {
  test(`比賽畫面與成績表對齊目標稿（${vp.label}）`, async ({ browser }) => {
    test.setTimeout(180_000)
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      locale: 'zh-TW',
      hasTouch: vp.touch,
      isMobile: vp.touch,
    })
    const page = await context.newPage()
    await startSolo(page, '驗收甲')
    await page.getByTestId('race-ai-count').selectOption('2')
    await page.getByTestId('race-start').click()
    await page.getByTestId('race-go').click()
    await expect.poll(async () => (await race(page))?.view.phase, { timeout: 10_000 }).toBe('racing')
    await expect(page.getByTestId('race-turn')).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.__taipei!.textures().every((t) => t.width > 0)), { timeout: 30_000 }).toBe(true)
    await page.waitForTimeout(3_000)

    await page.screenshot({ path: `${OUT}/actual-${vp.label}-race.png` })
    const racing = compare(RACE[vp.label], await measure(page, RACE[vp.label]), 'race', vp.width, vp.height)
    writeDiff(vp.label, 'race', '比賽畫面', racing)
    await sideBySide(browser, vp.label, 'race', vp.width, vp.height)

    const { checkpoints } = (await race(page))!
    for (const [k, c] of checkpoints.entries()) {
      await page.evaluate(([x, z]) => window.__taipei!.teleport(x!, z!), [c.x, c.z])
      await expect.poll(async () => (await race(page))!.view.cp).toBe(k + 1)
    }
    await expect(page.getByTestId('race-results')).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/actual-${vp.label}-results.png` })
    const results = compare(RESULTS[vp.label], await measure(page, RESULTS[vp.label]), 'results', vp.width, vp.height)
    writeDiff(vp.label, 'results', '成績表', results)
    await sideBySide(browser, vp.label, 'results', vp.width, vp.height)

    await context.close()
    expect([...racing.problems, ...results.problems]).toEqual([])
  })
}
