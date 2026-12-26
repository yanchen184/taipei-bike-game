import { describe, expect, test } from 'vitest'
import { createApp } from '../src/api'
import { MAX_REPORTS, REPORTS_PER_HOUR, handleBenchRequest } from '../src/bench'
import { memoryStorage } from './tickets'

const URL = 'https://bike-api.yanchen.app/api/bench'
const report = {
  id: 'a1b2c3',
  version: 'abc',
  device: { ua: 'Mozilla/5.0', screen: [390, 844], viewport: [390, 700], dpr: 3, renderer: 'Apple GPU' },
  runs: [{ id: 'classic', median: 60, low1: 41.2, frames: 3600, seconds: 60 }],
  skipped: [],
  complete: false,
  automated: false,
}
const post = (body: string, headers: Record<string, string> = {}) => new Request(URL, { method: 'POST', body, headers })

describe('效能量測 API', () => {
  test('存進去的量測讀得回來，多餘欄位不存', async () => {
    const storage = memoryStorage()
    const at = Date.parse('2026-12-24T10:00:00Z')
    expect((await handleBenchRequest(post(JSON.stringify({ ...report, name: '阿明' })), storage, () => at)).status).toBe(201)
    expect(await (await handleBenchRequest(new Request(URL), storage)).json()).toEqual({ reports: [{ at: '2026-12-24T10:00:00.000Z', updated: '2026-12-24T10:00:00.000Z', ...report }] })
  })

  test('帶 id 只讀那一筆，回應不可快取', async () => {
    const storage = memoryStorage()
    for (const id of ['one', 'two']) await handleBenchRequest(post(JSON.stringify({ ...report, id })), storage)
    const read = async (id: string) => handleBenchRequest(new Request(`${URL}?id=${id}`), storage)
    expect(((await (await read('one')).json()) as { reports: { id: string }[] }).reports.map((r) => r.id)).toEqual(['one'])
    expect(await (await read('none')).json()).toEqual({ reports: [] })
    expect((await read('one')).headers.get('cache-control')).toBe('no-store')
  })

  test('內容還在上傳時有別台送完，兩筆都留著', async () => {
    const storage = memoryStorage()
    let finish = () => undefined as void
    const slow = new ReadableStream<Uint8Array>({
      start(controller) {
        finish = () => {
          controller.enqueue(new TextEncoder().encode(JSON.stringify({ ...report, id: 'slow' })))
          controller.close()
        }
      },
    })
    const pending = handleBenchRequest(new Request(URL, { method: 'POST', body: slow, duplex: 'half' } as RequestInit), storage)
    await new Promise((resolve) => setTimeout(resolve, 10))
    await handleBenchRequest(post(JSON.stringify({ ...report, id: 'fast' })), storage)
    finish()
    expect((await pending).status).toBe(201)
    expect((storage.map.get('reports') as { id: string }[]).map((r) => r.id).sort()).toEqual(['fast', 'slow'])
  })

  test('太大、不是 JSON、格式不符都不收', async () => {
    const storage = memoryStorage()
    expect((await handleBenchRequest(post('x'.repeat(5000)), storage)).status).toBe(413)
    expect((await handleBenchRequest(post('{'), storage)).status).toBe(400)
    expect((await handleBenchRequest(post('{}'), storage)).status).toBe(400)
    expect(storage.map.size).toBe(0)
  })

  test('同一次量測的新進度更新同一筆，晚到的舊進度不覆蓋', async () => {
    const storage = memoryStorage()
    const done = { ...report, runs: [...report.runs, { ...report.runs[0]!, id: 'high' }], complete: true }
    const send = async (body: unknown, at: string) => (await handleBenchRequest(post(JSON.stringify(body)), storage, () => Date.parse(at))).status
    expect(await send({ ...report, runs: [] }, '2026-12-24T10:00:00Z')).toBe(201)
    expect(await send(done, '2026-12-24T10:01:00Z')).toBe(200)
    expect(await send(report, '2026-12-24T10:02:00Z')).toBe(200)
    expect(storage.map.get('reports')).toEqual([{ at: '2026-12-24T10:00:00.000Z', updated: '2026-12-24T10:01:00.000Z', ...done }])
  })

  test('到了每小時上限，進行中的量測仍可更新', async () => {
    const storage = memoryStorage()
    const send = async (body: unknown) => (await handleBenchRequest(post(JSON.stringify(body)), storage, () => 0)).status
    for (let k = 0; k < REPORTS_PER_HOUR; k++) await send({ ...report, id: `run-${k}`, runs: [] })
    expect(await send(report)).toBe(429)
    expect(await send({ ...report, id: 'run-0' })).toBe(200)
  })

  test('每小時筆數與保留筆數有上限', async () => {
    const storage = memoryStorage()
    let at = 0
    let n = 0
    const send = async () => (await handleBenchRequest(post(JSON.stringify({ ...report, id: `run-${n++}` })), storage, () => at)).status
    for (let k = 0; k < REPORTS_PER_HOUR; k++) expect(await send()).toBe(201)
    expect(await send()).toBe(429)
    for (let k = 0; k < MAX_REPORTS; k++) {
      at += 60 * 60 * 1000
      expect(await send()).toBe(201)
    }
    expect((storage.map.get('reports') as unknown[]).length).toBe(MAX_REPORTS)
  })

  test('不用票證，但外來網站不能送', async () => {
    const storage = memoryStorage()
    const app = createApp({
      verify: () => Promise.reject(new Error('不該驗票')),
      allowedOrigins: ['https://bike.yanchen.app'],
      dispatch: () => Promise.reject(new Error('不該轉給玩家')),
      bench: (request) => handleBenchRequest(request, storage),
    })
    const ok = await app(post(JSON.stringify(report), { origin: 'https://bike.yanchen.app' }))
    expect(ok.status).toBe(201)
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://bike.yanchen.app')
    expect((await app(post(JSON.stringify(report), { origin: 'https://evil.example' }))).status).toBe(403)
  })
})
