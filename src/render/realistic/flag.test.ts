import { describe, expect, test } from 'vitest'
import { realisticHref, realisticRequested } from './flag'

describe('寫實街景開關', () => {
  test('只有 realistic=1 才開', () => {
    expect(realisticRequested('')).toBe(false)
    expect(realisticRequested('?realistic=0')).toBe(false)
    expect(realisticRequested('?debug=1&realistic=1')).toBe(true)
  })

  test('切換時保留其他網址參數', () => {
    expect(realisticHref('?debug=1', true)).toBe('?debug=1&realistic=1')
    expect(realisticHref('?debug=1&realistic=1', false)).toBe('?debug=1')
    expect(realisticHref('?realistic=1', false)).toBe('./')
  })
})
