import { MAX_REPORT_BYTES, parseReport, settledCount, type BenchReport } from '../../src/bench/report'
import type { KeyValueStorage } from './api'

/** 只留最近這麼多筆 */
export const MAX_REPORTS = 100
/** 所有裝置合計，每小時最多收這麼多筆 */
export const REPORTS_PER_HOUR = 30
const KEY = 'reports'
const HOUR_MS = 60 * 60 * 1000

interface StoredReport extends BenchReport {
  /** 開始量測的時間 */
  at: string
  /** 最後一次更新的時間 */
  updated: string
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

/** 手機效能量測：POST 存一筆或更新同一次量測、GET 讀全部（新的在前），帶 ?id= 只讀那一筆；不記 IP 也不記帳號 */
export async function handleBenchRequest(request: Request, storage: KeyValueStorage, now = () => Date.now()): Promise<Response> {
  const load = async () => (await storage.get<StoredReport[]>(KEY)) ?? []
  if (request.method === 'GET') {
    const id = new URL(request.url).searchParams.get('id')
    const reports = await load()
    return json(200, { reports: id === null ? reports : reports.filter((r) => r.id === id) })
  }
  if (request.method !== 'POST') return json(405, { error: '只接受 GET 與 POST' })
  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES) return json(413, { error: '請求內容太大' })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json(400, { error: '請求內容不是有效的 JSON' })
  }
  const report = parseReport(body)
  if (!report) return json(400, { error: '量測格式不符' })
  // 內容收完才讀舊資料：讀與寫之間不能等網路，否則重疊的請求會互相蓋掉
  const reports = await load()
  const time = new Date(now()).toISOString()
  const same = reports.find((r) => r.id === report.id)
  if (same) {
    // 重送或晚到的舊進度不覆蓋新的
    if (settledCount(report) > settledCount(same)) await storage.put(KEY, reports.map((r) => (r === same ? { at: same.at, updated: time, ...report } : r)))
    return json(200, { ok: true })
  }
  if (reports.filter((r) => now() - Date.parse(r.at) < HOUR_MS).length >= REPORTS_PER_HOUR) return json(429, { error: '量測太頻繁，請晚點再試' })
  await storage.put(KEY, [{ at: time, updated: time, ...report }, ...reports].slice(0, MAX_REPORTS))
  return json(201, { ok: true })
}
