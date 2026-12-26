import { describe, expect, test } from 'vitest'
import { generateCity } from '../sim/city'
import { generateCourse } from '../sim/course'
import { createBenchPath } from './path'
import { parseReport } from './report'
import { frameStats } from './stats'

const report = {
  id: 'a1b2c3',
  version: 'abc',
  device: { ua: 'Mozilla/5.0', screen: [390, 844], viewport: [390, 700], dpr: 3, renderer: 'Apple GPU' },
  runs: [{ id: 'classic', median: 60, low1: 41.2, frames: 3600, seconds: 60 }],
  skipped: [],
  complete: false,
  automated: false,
}

describe('效能量測', () => {
  test('中位數不受少數慢影格影響，1% low 只看最慢的那些', () => {
    const intervals = [...Array<number>(198).fill(10), 50, 50]
    expect(frameStats(intervals)).toEqual({ median: 100, low1: 20 })
    expect(frameStats([])).toEqual({ median: 0, low1: 0 })
  })

  test('只收已知欄位，其餘丟掉；格式不符不收', () => {
    expect(parseReport({ ...report, name: '阿明' })).toEqual(report)
    expect(parseReport({ ...report, id: undefined })).toBeNull()
    expect(parseReport({ ...report, complete: 'yes' })).toBeNull()
    expect(parseReport({ ...report, skipped: [{ id: 'high' }] })).toBeNull()
    expect(parseReport({ ...report, runs: Array(9).fill(report.runs[0]) })).toBeNull()
    expect(parseReport({ ...report, device: { ...report.device, ua: 'x'.repeat(401) } })).toBeNull()
    expect(parseReport({ ...report, runs: [{ ...report.runs[0], median: '60' }] })).toBeNull()
  })

  test('剛開始還沒有任何一段、或某段被跳過，都收得下', () => {
    const started = { ...report, runs: [] }
    const skipped = { ...report, skipped: [{ id: 'high', reason: '素材沒載到' }] }
    expect(parseReport(started)).toEqual(started)
    expect(parseReport(skipped)).toEqual(skipped)
  })

  test('固定路線：每 0.5 m 取一點都連續，且不會騎進建築', () => {
    const city = generateCity(20261009)
    const path = createBenchPath(generateCourse(city, 1).nodes)
    for (let d = 0.5; d < path.length - 6; d += 0.5) {
      const [a, b] = [path.poseAt(d - 0.5).pos, path.poseAt(d).pos]
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.51)
      expect(city.colliders.some((r) => b.x > r.minX && b.x < r.maxX && b.z > r.minZ && b.z < r.maxZ)).toBe(false)
    }
  })
})
