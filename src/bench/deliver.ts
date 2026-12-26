import type { BenchReport } from './report'

/** 單次請求等這麼久（毫秒）沒回應就算失敗 */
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

async function attempt(url: string, body: string, signal: AbortSignal, fetcher: typeof fetch): Promise<Attempt> {
  const timeout = new AbortController()
  const cancel = () => timeout.abort()
  const timer = setTimeout(cancel, TIMEOUT_MS)
  signal.addEventListener('abort', cancel, { once: true })
  try {
    // text/plain 不觸發 CORS 預檢；keepalive 讓關掉頁面時送到一半的請求繼續送完
    const response = await fetcher(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body, keepalive: true, signal: timeout.signal })
    if (response.ok) return { delivery: { ok: true }, retry: false }
    return { delivery: { ok: false, reason: await serverReason(response) }, retry: response.status >= 500 }
  } catch (e) {
    const reason = timeout.signal.aborted ? `伺服器 ${TIMEOUT_MS / 1000} 秒沒有回應` : `連不到伺服器（${e instanceof Error ? e.message : String(e)}）`
    return { delivery: { ok: false, reason }, retry: true }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

/** 送出量測；連不上或伺服器錯誤時自動重試，內容不被接受就直接回報原因 */
export async function deliver(url: string, report: BenchReport, { signal, fetcher = fetch, waits = RETRY_WAITS_MS }: DeliverOptions): Promise<Delivery> {
  const body = JSON.stringify(report)
  for (let k = 0; ; k++) {
    const { delivery, retry } = await attempt(url, body, signal, fetcher)
    if (delivery.ok || !retry || signal.aborted || k >= waits.length) return delivery
    await wait(waits[k]!, signal)
  }
}
