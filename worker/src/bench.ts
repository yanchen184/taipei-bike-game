import { MAX_REPORT_BYTES, parseReport, type BenchReport } from '../../src/bench/report'
import type { KeyValueStorage } from './api'

/** 只留最近這麼多筆 */
export const MAX_REPORTS = 100
/** 所有裝置合計，每小時最多收這麼多筆 */
export const REPORTS_PER_HOUR = 30
const KEY = 'reports'
const HOUR_MS = 60 * 60 * 1000

interface StoredReport extends BenchReport {
  at: string
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

/** 手機效能量測：POST 存一筆、GET 讀全部（新的在前）；不記 IP 也不記帳號 */
export async function handleBenchRequest(request: Request, storage: KeyValueStorage, now = () => Date.now()): Promise<Response> {
  const reports = (await storage.get<StoredReport[]>(KEY)) ?? []
  if (request.method === 'GET') return json(200, { reports })
  if (request.method !== 'POST') return json(405, { error: '只接受 GET 與 POST' })
  const recent = reports.filter((r) => now() - Date.parse(r.at) < HOUR_MS)
  if (recent.length >= REPORTS_PER_HOUR) return json(429, { error: '量測太頻繁，請晚點再試' })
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
  await storage.put(KEY, [{ at: new Date(now()).toISOString(), ...report }, ...reports].slice(0, MAX_REPORTS))
  return json(201, { ok: true })
}
