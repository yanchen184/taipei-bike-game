import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EngineContext } from '../game/EngineContext'
import { GameEngine } from '../game/engine'
import { createKeyboard } from '../game/input'
import { DEFAULT_SAVE_API_ORIGIN, originOr } from '../net/lobby'
import { World } from '../render/World'
import { generateCourse } from '../sim/course'
import { readDevice } from './device'
import { LAP_SECONDS, PHASES } from './phases'
import { Recorder } from './Recorder'
import { settledCount, type BenchReport, type BenchRun } from './report'
import { Results } from './Results'
import { useDelivery, type DeliveryState } from './useDelivery'

const API = `${originOr(import.meta.env.VITE_SAVE_API_ORIGIN, DEFAULT_SAVE_API_ORIGIN)}/api/bench`
const BENCH_SEED = 20261009
/** 一段畫面在前景超過這麼多秒還沒量完就跳過 */
const PHASE_LIMIT_SECONDS = LAP_SECONDS + 45

const memoryStorage = { getItem: () => null, setItem: () => undefined }

function newEngine(): GameEngine {
  const engine = new GameEngine({ seed: BENCH_SEED, name: '量測', storage: memoryStorage, now: () => Date.now() })
  engine.mountBike(generateCourse(engine.city, 1).grid[0]!)
  return engine
}

const newReport = (): BenchReport => ({
  id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''),
  version: import.meta.env.VITE_COMMIT_SHA,
  device: readDevice(),
  runs: [],
  skipped: [],
  complete: false,
  automated: navigator.webdriver === true,
})

const withProgress = (report: BenchReport, change: Partial<Pick<BenchReport, 'runs' | 'skipped'>>): BenchReport => {
  const next = { ...report, ...change }
  return { ...next, complete: settledCount(next) === PHASES.length }
}

/** 量測途中不讓螢幕自動關閉；瀏覽器不支援或拒絕時照常量測 */
function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let active = true
    const request = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (!active) await lock.release()
      } catch (e) {
        console.warn('無法保持螢幕開啟', e)
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}

/** 頁面在前景累計這麼多秒後呼叫一次 onLimit */
function useVisibleLimit(seconds: number, onLimit: () => void): void {
  useEffect(() => {
    let left = seconds
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || --left > 0) return
      clearInterval(timer)
      onLimit()
    }, 1000)
    return () => clearInterval(timer)
  }, [seconds, onLimit])
}

/** 3D 畫面整個掛掉時回報原因，由外層換下一段 */
class PhaseBoundary extends Component<{ onFail: (reason: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error): void {
    console.error('量測畫面錯誤', error)
    this.props.onFail(`畫面錯誤：${error.message}`)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

const PROGRESS_NOTES: Readonly<Record<DeliveryState['status'], string>> = { sending: '儲存中…', sent: '目前進度已存到伺服器', failed: '還沒存到伺服器，量完會再送' }

interface MeasuringProps {
  report: BenchReport
  delivery: DeliveryState
  onRun: (run: BenchRun) => void
  onSkip: (id: string, reason: string) => void
}

function Measuring({ report, delivery, onRun, onSkip }: MeasuringProps) {
  const [engine] = useState(newEngine)
  const [keyboard] = useState(createKeyboard)
  const settled = settledCount(report)
  const phase = PHASES[settled]!
  const fail = useCallback((reason: string) => onSkip(phase.id, reason.slice(0, 120)), [onSkip, phase])
  const scene = useMemo(() => () => <Recorder key={phase.id} phase={phase} onDone={onRun} onFail={fail} />, [phase, onRun, fail])
  useVisibleLimit(PHASE_LIMIT_SECONDS, useCallback(() => fail(`${PHASE_LIMIT_SECONDS} 秒內沒有量完（素材沒載到，或畫面太慢）`), [fail]))

  return (
    <EngineContext.Provider value={engine}>
      <div className="relative h-screen w-screen overflow-hidden bg-black">
        {/* 跳過一段後整個畫布重建 */}
        <PhaseBoundary key={report.skipped.length} onFail={fail}>
          <World keyboard={keyboard} ModeScene={scene} onScene={() => undefined} quality={phase.quality} />
        </PhaseBoundary>
        <div className="pointer-events-none absolute inset-x-4 top-6 space-y-2 rounded-xl bg-black/75 p-4 text-center text-white">
          <p data-testid="bench-progress" className="text-lg font-bold">
            量測中（{settled + 1}／{PHASES.length}）：{phase.label}
          </p>
          <div className="flex gap-1" aria-hidden>
            {PHASES.map((p, k) => (
              <span key={p.id} className={`h-1.5 flex-1 rounded-full ${k < settled ? 'bg-amber-400' : k === settled ? 'bg-amber-400/40' : 'bg-white/20'}`} />
            ))}
          </div>
          <p className="text-sm text-stone-200">還在量，約 1 分半，量完會換成結果頁。請不要切到別的 App。</p>
          <p data-testid="bench-delivery" className="text-sm text-stone-300">
            {PROGRESS_NOTES[delivery.status]}
          </p>
        </div>
      </div>
    </EngineContext.Provider>
  )
}

/** ?bench=1：自動騎固定路線，依序量每種畫面的 FPS；開始時與每量完一段都傳回一次 */
export default function BenchApp() {
  const [report, setReport] = useState(newReport)
  const { state, resend } = useDelivery(API, report)
  useWakeLock()

  const onRun = useCallback((run: BenchRun) => setReport((r) => withProgress(r, { runs: [...r.runs, run] })), [])
  const onSkip = useCallback(
    (id: string, reason: string) =>
      setReport((r) => ([...r.runs, ...r.skipped].some((s) => s.id === id) ? r : withProgress(r, { skipped: [...r.skipped, { id, reason }] }))),
    [],
  )

  if (report.complete) return <Results report={report} state={state} onResend={resend} />
  return <Measuring key="measuring" report={report} delivery={state} onRun={onRun} onSkip={onSkip} />
}
