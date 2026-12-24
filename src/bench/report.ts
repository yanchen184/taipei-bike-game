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

export interface BenchDevice {
  ua: string
  screen: readonly [number, number]
  viewport: readonly [number, number]
  dpr: number
  renderer: string
}

export interface BenchReport {
  version: string
  device: BenchDevice
  runs: readonly BenchRun[]
}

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

/** 只留下已知欄位；格式不符回傳 null */
export function parseReport(v: unknown): BenchReport | null {
  if (v === null || typeof v !== 'object') return null
  const { version, device, runs } = v as Record<string, unknown>
  if (device === null || typeof device !== 'object' || !Array.isArray(runs) || runs.length === 0 || runs.length > MAX_RUNS) return null
  const d = device as Record<string, unknown>
  const [v0, ua, screen, viewport, dpr, renderer] = [text(version, 48), text(d.ua, 400), pair(d.screen), pair(d.viewport), number(d.dpr, 16), text(d.renderer, 200)]
  const parsed = runs.map(parseRun)
  if (v0 === null || ua === null || !screen || !viewport || dpr === null || renderer === null || parsed.includes(null)) return null
  return { version: v0, device: { ua, screen, viewport, dpr, renderer }, runs: parsed as BenchRun[] }
}
