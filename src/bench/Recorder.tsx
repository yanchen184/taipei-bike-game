import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useEngine } from '../game/EngineContext'
import { useRealistic } from '../render/realistic/context'
import { generateCourse } from '../sim/course'
import { createBenchPath } from './path'
import { LAP_SECONDS, type Phase } from './phases'
import type { BenchRun } from './report'
import { frameStats } from './stats'

const SPEED = 8
/** 畫面切換後先跑這麼久（毫秒）才開始記錄，避開編譯與上傳貼圖 */
const SETTLE_MS = 3000
/** 間隔超過這個值（毫秒）代表畫面曾被切到背景，不列入 */
const PAUSED_MS = 1000

interface RecorderProps {
  phase: Phase
  onDone: (run: BenchRun) => void
  onFail: (reason: string) => void
}

/** 沿固定路線帶著玩家前進，並記錄每個影格的間隔 */
export function Recorder({ phase, onDone, onFail }: RecorderProps) {
  const engine = useEngine()
  const canvas = useThree((s) => s.gl.domElement)
  const kit = useRealistic()
  const ready = phase.quality === (kit?.tier ?? 'off')
  const path = useMemo(() => createBenchPath(generateCourse(engine.city, 1).nodes), [engine])
  const run = useRef({ since: 0, last: 0, ridden: 0, intervals: [] as number[], done: false })

  useEffect(() => {
    const lost = () => onFail('瀏覽器中斷了 3D 繪圖（WebGL context lost）')
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [canvas, onFail])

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
    if (r.ridden < LAP_SECONDS) return
    r.done = true
    onDone({ id: phase.id, ...frameStats(r.intervals), frames: r.intervals.length, seconds: Math.round(r.ridden) })
  }, -0.5)
  return null
}
