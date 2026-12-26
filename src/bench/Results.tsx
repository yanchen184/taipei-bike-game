import { useState } from 'react'
import { PHASES } from './phases'
import type { BenchReport } from './report'
import type { DeliveryState } from './useDelivery'

interface ResultsProps {
  report: BenchReport
  state: DeliveryState
  onResend: () => void
}

const TITLES: Readonly<Record<DeliveryState['status'], string>> = { sending: '送出中…', sent: '已送出', failed: '送出失敗' }

export function Results({ report, state, onResend }: ResultsProps) {
  const [finishedAt] = useState(() => new Date().toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' }))
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-900 p-6 text-white">
      <div className="w-full max-w-sm space-y-5">
        <div aria-live="polite" className="space-y-2">
          <h1 data-testid="bench-status" className="text-3xl font-black tracking-tight">
            {TITLES[state.status]}
          </h1>
          {state.status === 'sent' && <p className="text-stone-300">已從伺服器讀回確認，可以關掉這一頁了。</p>}
          {state.status === 'failed' && (
            <p data-testid="bench-reason" className="break-words text-stone-300">
              原因：{state.reason}
            </p>
          )}
          <p data-testid="bench-id" className="text-sm tabular-nums text-stone-400">
            編號 {report.id.slice(0, 8)}・{finishedAt}・版本 {report.version.slice(0, 7)}
          </p>
        </div>
        <table className="w-full text-left text-lg tabular-nums">
          <thead className="text-sm text-stone-400">
            <tr>
              <th className="py-1 font-medium">畫面</th>
              <th className="font-medium">FPS 中位數</th>
              <th className="font-medium">1% low</th>
            </tr>
          </thead>
          <tbody>
            {PHASES.map(({ id, label }) => {
              const run = report.runs.find((r) => r.id === id)
              return (
                <tr key={id} className="border-t border-stone-700 align-top">
                  <td className="py-2 pr-2">{label}</td>
                  {run ? (
                    <>
                      <td className="py-2">{run.median}</td>
                      <td className="py-2">{run.low1}</td>
                    </>
                  ) : (
                    <td colSpan={2} className="py-2 text-sm text-amber-300">
                      沒量到：{report.skipped.find((s) => s.id === id)?.reason}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
        {state.status === 'failed' && (
          <button type="button" onClick={onResend} className="min-h-12 w-full rounded-lg bg-amber-400 font-bold text-stone-900 active:bg-amber-300">
            再送一次
          </button>
        )}
      </div>
    </main>
  )
}
