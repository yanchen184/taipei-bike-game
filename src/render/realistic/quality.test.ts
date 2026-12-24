// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest'
import { FpsWatch, SLOW_SECONDS, TIERS, TIER_SPECS, quality } from './quality'

const run = (watch: FpsWatch, fps: number, seconds: number): number => {
  let fired = 0
  for (let k = 0; k < fps * seconds; k++) if (watch.push(1 / fps)) fired++
  return fired
}

describe('畫質', () => {
  beforeEach(() => {
    localStorage.clear()
    quality.reload()
  })

  test('連續 3 秒低於 40 FPS 才降一級', () => {
    const watch = new FpsWatch()
    expect(run(watch, 60, 10)).toBe(0)
    expect(run(watch, 30, SLOW_SECONDS - 1)).toBe(0)
    expect(run(watch, 60, 2)).toBe(0)
    expect(run(watch, 30, SLOW_SECONDS + 0.5)).toBe(1)
  })

  test('畫面停頓後重新計算，不會因為切回前景就降級', () => {
    const watch = new FpsWatch()
    run(watch, 30, SLOW_SECONDS - 0.5)
    expect(watch.push(2)).toBe(false)
    expect(run(watch, 30, 1)).toBe(0)
  })

  test('自動模式一路降到最低就停，重新開啟後記得', () => {
    expect(quality.get()).toEqual({ setting: 'auto', tier: 'high' })
    for (let k = 0; k < 5; k++) quality.degrade()
    expect(quality.get().tier).toBe('low')
    quality.reload()
    expect(quality.get()).toEqual({ setting: 'auto', tier: 'low' })
    quality.choose('auto')
    expect(quality.get().tier).toBe('high')
  })

  test('手動指定後不會自動降級', () => {
    quality.choose('high')
    quality.degrade()
    quality.reload()
    expect(quality.get()).toEqual({ setting: 'high', tier: 'high' })
  })

  test('存壞的設定改用自動', () => {
    localStorage.setItem('taipei-bike-quality', '{"setting":"ultra"}')
    quality.reload()
    expect(quality.get().setting).toBe('auto')
  })

  test('每降一級都比上一級省', () => {
    const specs = TIERS.map((t) => TIER_SPECS[t])
    specs.slice(1).forEach((s, k) => {
      expect(s.dpr).toBeLessThan(specs[k]!.dpr)
      expect(s.far).toBeLessThan(specs[k]!.far)
      expect(s.shadow).toBeLessThan(specs[k]!.shadow)
    })
  })
})
