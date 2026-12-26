import { describe, expect, test, vi } from 'vitest'
import { deliver } from './deliver'
import type { BenchReport } from './report'

const report: BenchReport = {
  id: 'a1b2c3',
  version: 'abc',
  device: { ua: 'Mozilla/5.0', screen: [390, 844], viewport: [390, 700], dpr: 3, renderer: 'Apple GPU' },
  runs: [],
  skipped: [],
  complete: false,
  automated: false,
}
const reply = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }))
const saved = (stored: BenchReport | null = report) => (_: unknown, init?: RequestInit) => reply(200, init?.method === 'POST' ? { ok: true } : { reports: stored ? [stored] : [] })()
const offline = () => Promise.reject(new TypeError('Load failed'))
const send = (fetcher: typeof fetch, signal = new AbortController().signal) => deliver('https://api.test/api/bench', report, { signal, fetcher, waits: [0, 0] })

describe('量測送出', () => {
  test('不觸發 CORS 預檢，關掉頁面也會送完', async () => {
    const fetcher = vi.fn<typeof fetch>(saved())
    expect(await send(fetcher)).toEqual({ ok: true })
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ method: 'POST', keepalive: true, headers: { 'content-type': 'text/plain' }, body: JSON.stringify(report) })
  })

  test('連不上或伺服器錯誤時重試，成功就停', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementationOnce(offline).mockImplementationOnce(reply(500, {})).mockImplementation(saved())
    expect(await send(fetcher)).toEqual({ ok: true })
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  test('伺服器說成功但讀不回來，或讀回的進度比較舊，都算失敗', async () => {
    const done = { ...report, skipped: [{ id: 'high', reason: '素材沒載到' }] }
    const missing = { ok: false, reason: '已送到，但從伺服器讀不回這一筆' }
    expect(await send(saved(null))).toEqual(missing)
    expect(await deliver('https://api.test/api/bench', done, { signal: new AbortController().signal, fetcher: saved(report), waits: [] })).toEqual(missing)
  })

  test('重試用完，回報原因', async () => {
    const fetcher = vi.fn<typeof fetch>(offline)
    expect(await send(fetcher)).toEqual({ ok: false, reason: '連不到伺服器（Load failed）' })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  test('伺服器不收時不重試，顯示伺服器說的原因', async () => {
    const fetcher = vi.fn<typeof fetch>(reply(429, { error: '量測太頻繁，請晚點再試' }))
    expect(await send(fetcher)).toEqual({ ok: false, reason: '量測太頻繁，請晚點再試（HTTP 429）' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  test('取消後不再重試', async () => {
    const abort = new AbortController()
    const fetcher = vi.fn<typeof fetch>(() => (abort.abort(), offline()))
    await send(fetcher, abort.signal)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
