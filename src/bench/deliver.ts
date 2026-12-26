import { settledCount, type BenchReport } from './report'

/** 送出加讀回等這麼久（毫秒）沒完成就算失敗 */
const TIMEOUT_MS = 10_000
/** 失敗後隔多久（毫秒）再試；全部用完才回報失敗 */
export const RETRY_WAITS_MS: readonly number[] = [1000, 3000, 8000]

export type Delivery = { ok: true } | { ok: false; reason: string }

interface DeliverOptions {
  signal: AbortSignal
  fetcher?: typeof fetch
  waits?: readonly number[]
}

interface Attempt {
  delivery: Delivery
  retry: boolean
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })

async function serverReason(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null)
  const error = body !== null && typeof body === 'object' ? (body as Record<string, unknown>).error : null
  return typeof error === 'string' ? `${error}（HTTP ${response.status}）` : `伺服器回應 HTTP ${response.status}`
}

/** 從伺服器讀回這一筆，進度不少於送出的才算存好 */
async function readBack(url: string, report: BenchReport, signal: AbortSignal, fetcher: typeof fetch): Promise<Delivery> {
  const response = await fetcher(`${url}?id=${report.id}`, { cache: 'no-store', signal })
  if (!response.ok) return { ok: false, reason: `已送到，但讀回時失敗：${await serverReason(response)}` }
  const { reports } = (await response.json()) as { reports?: readonly BenchReport[] }
  const stored = reports?.find((r) => r.id === report.id)
  if (stored && settledCount(stored) >= settledCount(report)) return { ok: true }
  return { ok: false, reason: '已送到，但從伺服器讀不回這一筆' }
}

async function attempt(url: string, report: BenchReport, signal: AbortSignal, fetcher: typeof fetch): Promise<Attempt> {
  const timeout = new AbortController()
  const cancel = () => timeout.abort()
  const timer = setTimeout(cancel, TIMEOUT_MS)
  signal.addEventListener('abort', cancel, { once: true })
  try {
    // text/plain 不觸發 CORS 預檢；keepalive 讓關掉頁面時送到一半的請求繼續送完
    const response = await fetcher(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(report), keepalive: true, signal: timeout.signal })
    if (response.ok) {
      const delivery = await readBack(url, report, timeout.signal, fetcher)
      return { delivery, retry: !delivery.ok }
    }
    return { delivery: { ok: false, reason: await serverReason(response) }, retry: response.status >= 500 }
  } catch (e) {
    const reason = timeout.signal.aborted ? `伺服器 ${TIMEOUT_MS / 1000} 秒沒有回應` : `連不到伺服器（${e instanceof Error ? e.message : String(e)}）`
    return { delivery: { ok: false, reason }, retry: true }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

/** 送出量測並讀回確認；連不上或伺服器錯誤時自動重試，內容不被接受就直接回報原因 */
export async function deliver(url: string, report: BenchReport, { signal, fetcher = fetch, waits = RETRY_WAITS_MS }: DeliverOptions): Promise<Delivery> {
  for (let k = 0; ; k++) {
    const { delivery, retry } = await attempt(url, report, signal, fetcher)
    if (delivery.ok || !retry || signal.aborted || k >= waits.length) return delivery
    await wait(waits[k]!, signal)
  }
}
