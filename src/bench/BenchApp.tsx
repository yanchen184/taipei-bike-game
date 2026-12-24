import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EngineContext, useEngine } from '../game/EngineContext'
import { GameEngine } from '../game/engine'
import { createKeyboard } from '../game/input'
import { DEFAULT_SAVE_API_ORIGIN, originOr } from '../net/lobby'
import type { Quality } from '../render/realistic/quality'
import { useRealistic } from '../render/realistic/context'
import { World } from '../render/World'
import { generateCourse } from '../sim/course'
import { createBenchPath } from './path'
import type { BenchDevice, BenchReport, BenchRun } from './report'
import { frameStats } from './stats'

const API = `${originOr(import.meta.env.VITE_SAVE_API_ORIGIN, DEFAULT_SAVE_API_ORIGIN)}/api/bench`
const BENCH_SEED = 20261009
/** 每圈秒數：每種畫面都從起點騎同一段路；?lap= 可改短，供本機反覆量測 */
const LAP_SECONDS = Number(new URLSearchParams(window.location.search).get('lap')) || 20
const SPEED = 8
/** 畫面切換後先跑這麼久（毫秒）才開始記錄，避開編譯與上傳貼圖 */
const SETTLE_MS = 3000
/** 間隔超過這個值（毫秒）代表畫面曾被切到背景，不列入 */
const PAUSED_MS = 1000

interface Phase {
  id: string
  label: string
  quality: Quality
  laps: number
}

const PHASES: readonly Phase[] = [
  { id: 'classic', label: '原本的畫面', quality: 'off', laps: 3 },
  { id: 'high', label: '寫實街景・高', quality: 'high', laps: 1 },
  { id: 'medium', label: '寫實街景・中', quality: 'medium', laps: 1 },
  { id: 'low', label: '寫實街景・低', quality: 'low', laps: 1 },
]

const memoryStorage = { getItem: () => null, setItem: () => undefined }

function newEngine(): GameEngine {
  const engine = new GameEngine({ seed: BENCH_SEED, name: '量測', storage: memoryStorage, now: () => Date.now() })
  engine.mountBike(generateCourse(engine.city, 1).grid[0]!)
  return engine
}

interface RecorderProps {
  phase: Phase
  onDone: (run: BenchRun, device: BenchDevice) => void
}

/** 沿固定路線帶著玩家前進，並記錄每個影格的間隔 */
function Recorder({ phase, onDone }: RecorderProps) {
  const engine = useEngine()
  const gl = useThree((s) => s.gl)
  const kit = useRealistic()
  const ready = phase.quality === (kit?.tier ?? 'off')
  const path = useMemo(() => createBenchPath(generateCourse(engine.city, 1).nodes), [engine])
  const run = useRef({ since: 0, last: 0, ridden: 0, intervals: [] as number[], done: false })

  useFrame(() => {
    const r = run.current
    if (r.done) return
    const now = performance.now()
    const interval = now - r.last
    r.last = now
    if (!ready) return
    if (r.since === 0) {
      r.since = now
      engine.setTime(0)
    }
    if (now - r.since > SETTLE_MS && interval < PAUSED_MS) {
      r.intervals.push(interval)
      r.ridden += interval / 1000
    }
    const { pos, heading } = path.poseAt((r.ridden % LAP_SECONDS) * SPEED)
    engine.teleport(pos.x, pos.z, heading)
    if (r.ridden < phase.laps * LAP_SECONDS) return
    r.done = true
    const context = gl.getContext()
    const info = context.getExtension('WEBGL_debug_renderer_info')
    onDone(
      { id: phase.id, ...frameStats(r.intervals), frames: r.intervals.length, seconds: Math.round(r.ridden) },
      {
        ua: navigator.userAgent.slice(0, 400),
        screen: [window.screen.width, window.screen.height],
        viewport: [window.innerWidth, window.innerHeight],
        dpr: window.devicePixelRatio,
        renderer: String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER)).slice(0, 200),
      },
    )
  }, -0.5)
  return null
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

async function send(report: BenchReport): Promise<void> {
  const response = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
}

type Sending = 'sending' | 'sent' | 'failed'

function Results({ report }: { report: BenchReport }) {
  const [state, setState] = useState<Sending>('sending')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setState('sending')
    send(report).then(
      () => setState('sent'),
      (e: unknown) => {
        console.error('量測結果送出失敗', e)
        setState('failed')
      },
    )
  }, [report, attempt])
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-900 p-6 text-white">
      <div className="w-full max-w-sm space-y-5">
        <h1 data-testid="bench-status" className="text-3xl font-black">
          {{ sending: '送出中…', sent: '已送出', failed: '送出失敗' }[state]}
        </h1>
        <table className="w-full text-left text-lg tabular-nums">
          <thead className="text-sm text-stone-400">
            <tr>
              <th className="py-1 font-medium">畫面</th>
              <th className="font-medium">FPS 中位數</th>
              <th className="font-medium">1% low</th>
            </tr>
          </thead>
          <tbody>
            {report.runs.map((r) => (
              <tr key={r.id} className="border-t border-stone-700">
                <td className="py-2">{PHASES.find((p) => p.id === r.id)?.label}</td>
                <td>{r.median}</td>
                <td>{r.low1}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {state === 'sent' && <p className="text-stone-300">可以關掉這一頁了。</p>}
        {state === 'failed' && (
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-12 w-full rounded-lg bg-amber-400 font-bold text-stone-900">
            再送一次
          </button>
        )}
      </div>
    </main>
  )
}

/** ?bench=1：自動騎固定路線，依序量每種畫面的 FPS 並送出 */
export default function BenchApp() {
  const [engine] = useState(newEngine)
  const [keyboard] = useState(createKeyboard)
  const [runs, setRuns] = useState<readonly BenchRun[]>([])
  const [device, setDevice] = useState<BenchDevice | null>(null)
  useWakeLock()

  const phase = PHASES[runs.length]
  const report = useMemo<BenchReport | null>(() => (!phase && device ? { version: import.meta.env.VITE_COMMIT_SHA, device, runs } : null), [phase, device, runs])
  const onDone = (run: BenchRun, measured: BenchDevice) => {
    setDevice(measured)
    setRuns((all) => [...all, run])
  }
  const scene = useMemo(() => (phase ? () => <Recorder key={phase.id} phase={phase} onDone={onDone} /> : () => null), [phase])

  if (report) return <Results report={report} />
  if (!phase) return null
  return (
    <EngineContext.Provider value={engine}>
      <div className="relative h-screen w-screen overflow-hidden bg-black">
        <World keyboard={keyboard} ModeScene={scene} onScene={() => undefined} quality={phase.quality} />
        <p data-testid="bench-progress" className="pointer-events-none absolute inset-x-4 top-6 rounded-xl bg-black/70 p-4 text-center text-lg font-bold text-white">
          量測中（{runs.length + 1}／{PHASES.length}）：{phase.label}
          <span className="block text-sm font-normal text-stone-300">約 2 分鐘，放著就好，不要切到別的 App</span>
        </p>
      </div>
    </EngineContext.Provider>
  )
}
