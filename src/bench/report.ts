/** 量測結果的格式；網頁送出與 Worker 驗證共用 */
export interface BenchRun {
  id: string
  /** FPS 中位數 */
  median: number
  /** 最慢 1% 影格的平均 FPS */
  low1: number
  frames: number
  seconds: number
}

/** 沒量成的一段與原因 */
export interface BenchSkip {
  id: string
  reason: string
}

export interface BenchDevice {
  ua: string
  screen: readonly [number, number]
  viewport: readonly [number, number]
  dpr: number
  renderer: string
}

export interface BenchReport {
  /** 同一次量測每量完一段就重送一次，伺服器用它更新同一筆 */
  id: string
  version: string
  device: BenchDevice
  runs: readonly BenchRun[]
  skipped: readonly BenchSkip[]
  /** 每一段都量完或跳過 */
  complete: boolean
  /** 由自動化瀏覽器（Playwright 等）送出，不是真人的裝置 */
  automated: boolean
}

/** 已經有結果的段數 */
export const settledCount = (r: Pick<BenchReport, 'runs' | 'skipped'>): number => r.runs.length + r.skipped.length

export const MAX_REPORT_BYTES = 4096
const MAX_RUNS = 8

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)
const number = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null)
const pair = (v: unknown): readonly [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null
  const [a, b] = [number(v[0], 20_000), number(v[1], 20_000)]
  return a === null || b === null ? null : [a, b]
}

function parseRun(v: unknown): BenchRun | null {
  if (v === null || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const [id, median, low1, frames, seconds] = [text(r.id, 24), number(r.median, 1000), number(r.low1, 1000), number(r.frames, 100_000), number(r.seconds, 600)]
  if (id === null || median === null || low1 === null || frames === null || seconds === null) return null
  return { id, median, low1, frames, seconds }
}

function parseSkip(v: unknown): BenchSkip | null {
  if (v === null || typeof v !== 'object') return null
  const { id, reason } = v as Record<string, unknown>
  const [i, why] = [text(id, 24), text(reason, 120)]
  return i === null || why === null ? null : { id: i, reason: why }
}

/** 只留下已知欄位；格式不符回傳 null */
export function parseReport(v: unknown): BenchReport | null {
  if (v === null || typeof v !== 'object') return null
  const { id, version, device, runs, skipped, complete, automated } = v as Record<string, unknown>
  if (device === null || typeof device !== 'object' || !Array.isArray(runs) || !Array.isArray(skipped) || runs.length + skipped.length > MAX_RUNS || typeof complete !== 'boolean') return null
  const d = device as Record<string, unknown>
  const [id0, v0, ua, screen, viewport, dpr, renderer] = [text(id, 40), text(version, 48), text(d.ua, 400), pair(d.screen), pair(d.viewport), number(d.dpr, 16), text(d.renderer, 200)]
  const [parsedRuns, parsedSkips] = [runs.map(parseRun), skipped.map(parseSkip)]
  if (id0 === null || v0 === null || ua === null || !screen || !viewport || dpr === null || renderer === null || parsedRuns.includes(null) || parsedSkips.includes(null)) return null
  return { id: id0, version: v0, device: { ua, screen, viewport, dpr, renderer }, runs: parsedRuns as BenchRun[], skipped: parsedSkips as BenchSkip[], complete, automated: automated === true }
}
