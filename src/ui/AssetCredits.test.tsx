// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { ASSET_CREDITS } from './creditList'
import { Title } from './Title'

beforeEach(() => {
  // jsdom 沒有實作 dialog 的開關
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
  window.history.replaceState(null, '', '/')
  render(<Title initialName="小華" saveWasReset={false} account={{ kind: 'guest' }} onStart={() => {}} onOnline={() => Promise.resolve()} />)
})
afterEach(cleanup)

test('素材來源頁列出每件 CC BY 作品的作者與授權連結，關閉後消失', () => {
  fireEvent.click(screen.getByTestId('open-credits'))
  const page = screen.getByTestId('asset-credits')
  for (const group of ASSET_CREDITS) {
    expect(page.querySelector(`a[href="${group.licenseUrl}"]`)?.textContent).toBe(group.license)
    for (const item of group.items) {
      expect(page.textContent).toContain(item.author)
      expect(page.querySelector(`a[href="${item.url}"]`)).not.toBeNull()
    }
  }
  fireEvent.click(screen.getByTestId('credits-close'))
  expect(screen.queryByTestId('asset-credits')).toBeNull()
})

test('寫實街景預設開啟：取消勾選會寫進網址，再勾選就移除', () => {
  const toggle = screen.getByTestId('realistic-toggle') as HTMLInputElement
  expect(toggle.checked).toBe(true)
  fireEvent.click(toggle)
  expect(window.location.search).toBe('?realistic=0')
  fireEvent.click(toggle)
  expect(window.location.search).toBe('')
})
