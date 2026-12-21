import { expect, test } from '@playwright/test'
import { startSolo } from './helpers'

interface Box {
  x: number
  y: number
  w: number
  h: number
}

const PARTS: Record<string, string> = {
  clock: 'div:has(> [data-testid=clock])',
  quit: '[data-testid=race-quit]',
  info: 'div:has(> [data-testid=race-cp])',
  nav: '[data-testid=race-turn]',
  reset: '[data-testid=touch-reset]',
  camera: '[data-testid=touch-camera]',
  menu: '[data-testid=touch-menu]',
  stamina: '[data-testid=stamina]',
  speed: '[data-testid=speed]',
  minimap: '[data-testid=race-minimap]',
  controls: '[data-testid=controls]',
}

const BUTTONS = ['quit', 'reset', 'camera', 'menu']

const VIEWPORTS = [
  { width: 360, height: 640, touch: true },
  { width: 375, height: 667, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 414, height: 896, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1024, height: 768, touch: false },
  { width: 1440, height: 900, touch: false },
] as const

function overlaps(a: Box, c: Box): boolean {
  return a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h
}

for (const vp of VIEWPORTS) {
  test(`[D8-8] 比賽 HUD 在 ${vp.width}×${vp.height} 不重疊、不出界，按鈕至少 44 px（E2E）`, async ({ browser }, testInfo) => {
    test.setTimeout(90_000)
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.touch,
      isMobile: vp.touch,
    })
    const page = await context.newPage()
    await startSolo(page)
    await page.getByTestId('race-ai-count').selectOption('0')
    await page.getByTestId('race-start').click()
    await page.getByTestId('race-go').click()
    await expect.poll(() => page.evaluate(() => window.__taipei!.race()?.view.phase), { timeout: 15_000 }).toBe('racing')
    await expect(page.getByTestId('race-turn')).toBeVisible()
    await expect(page.getByTestId('speed')).toBeVisible()

    const boxes = await page.evaluate((parts) => {
      const out: Record<string, { x: number; y: number; w: number; h: number }> = {}
      for (const [key, sel] of Object.entries(parts)) {
        const r = document.querySelector(sel)?.getBoundingClientRect()
        if (r && r.width > 0) out[key] = { x: r.x, y: r.y, w: r.width, h: r.height }
      }
      return out
    }, PARTS)
    await page.screenshot({ path: testInfo.outputPath(`race-hud-${vp.width}x${vp.height}.png`) })
    await context.close()

    const keys = Object.keys(boxes)
    expect(keys).toEqual(expect.arrayContaining(['clock', 'quit', 'info', 'nav', 'stamina', 'speed', 'minimap']))
    if (vp.touch) expect(keys).toEqual(expect.arrayContaining(['reset', 'camera', 'menu']))
    const problems: string[] = []
    for (const k of keys) {
      const b = boxes[k]!
      if (b.x < 0 || b.y < 0 || b.x + b.w > vp.width + 0.5 || b.y + b.h > vp.height + 0.5) problems.push(`${k} 超出畫面`)
      if (BUTTONS.includes(k) && (b.w < 44 || b.h < 44)) problems.push(`${k} 小於 44 px`)
    }
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        if (overlaps(boxes[keys[i]!]!, boxes[keys[j]!]!)) problems.push(`${keys[i]} 與 ${keys[j]} 重疊`)
      }
    }
    expect(problems).toEqual([])
  })
}
