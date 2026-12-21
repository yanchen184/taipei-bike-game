import { describe, expect, test } from 'vitest'
import { bookCloseHint, interactHint, summonLabel } from './controlHints'

describe('D8 觸控與鍵盤的操作提示', () => {
  test('[D8-6] 觸控裝置的提示用右側按鈕名稱，不出現鍵盤按鍵', () => {
    for (const text of [interactHint('上車', true), summonLabel(true), bookCloseHint(true)]) {
      expect(text).not.toMatch(/按 [A-Z]|\([A-Z]\)|Esc/)
    }
    expect(interactHint('上車', true)).toBe('點「互動」上車')
  })

  test('[D8-6] 鍵盤裝置的提示保留按鍵', () => {
    expect(interactHint('上車', false)).toBe('按 E 上車')
    expect(summonLabel(false)).toBe('召喚腳踏車 (B)')
    expect(bookCloseHint(false)).toBe('按 M 或 Esc 關閉')
  })
})
