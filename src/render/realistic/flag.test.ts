import { describe, expect, test } from 'vitest'
import { realisticHref, realisticRequested } from './flag'

describe('寫實街景開關', () => {
  test('預設開啟，realistic=0 才關', () => {
    expect(realisticRequested('')).toBe(true)
    expect(realisticRequested('?debug=1&realistic=1')).toBe(true)
    expect(realisticRequested('?realistic=0')).toBe(false)
  })

  test('切換時保留其他網址參數', () => {
    expect(realisticHref('?debug=1', false)).toBe('?debug=1&realistic=0')
    expect(realisticHref('?debug=1&realistic=0', true)).toBe('?debug=1')
    expect(realisticHref('?realistic=0', true)).toBe('./')
  })
})
