import { useCallback, useEffect, useState } from 'react'
import { deliver, type Delivery } from './deliver'
import type { BenchReport } from './report'

export type DeliveryState = { status: 'sending' } | { status: 'sent' } | { status: 'failed'; reason: string }

interface Settled {
  report: BenchReport
  attempt: number
  delivery: Delivery
}

/** report 一有新進度就送出；失敗後重新連上網路或切回這一頁時自動再送 */
export function useDelivery(url: string, report: BenchReport): { state: DeliveryState; resend: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled | null>(null)
  const resend = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    const abort = new AbortController()
    void deliver(url, report, { signal: abort.signal }).then((delivery) => {
      if (!abort.signal.aborted) setSettled({ report, attempt, delivery })
    })
    return () => abort.abort()
  }, [url, report, attempt])

  const delivery = settled?.report === report && settled.attempt === attempt ? settled.delivery : null
  const failed = delivery !== null && !delivery.ok
  useEffect(() => {
    if (!failed) return
    const visible = () => document.visibilityState === 'visible' && resend()
    window.addEventListener('online', resend)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('online', resend)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [failed, resend])

  if (!delivery) return { state: { status: 'sending' }, resend }
  return { state: delivery.ok ? { status: 'sent' } : { status: 'failed', reason: delivery.reason }, resend }
}
