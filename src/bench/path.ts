import type { Pose, Vec2 } from '../sim/types'

/** 騎在路中央往右這麼遠（m）：汽車道與機車道之間 */
const LANE = 4.1
/** 車頭朝向前方這麼遠（m）的點，過彎時漸漸轉向 */
const LOOKAHEAD = 5

/** 沿路口折線往右偏移的路線；distance 為從起點騎過的距離 */
export function createBenchPath(nodes: readonly Vec2[]): { length: number; poseAt(distance: number, side?: number): Pose } {
  const dirs = nodes.slice(1).map((b, k) => {
    const a = nodes[k]!
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    return { x: (b.x - a.x) / len, z: (b.z - a.z) / len }
  })
  const line = (side: number): Vec2[] =>
    nodes.map((n, k) => {
      const [before, after] = [dirs[k - 1], dirs[k]]
      const straight = !before || !after || (before.x === after.x && before.z === after.z)
      const around = straight ? [(after ?? before)!] : [before, after]
      return around.reduce((p, d) => ({ x: p.x - d.z * side, z: p.z + d.x * side }), n)
    })
  const along = (points: readonly Vec2[], distance: number): Vec2 => {
    let left = distance
    for (let k = 0; ; k++) {
      const [a, b] = [points[k]!, points[k + 1]!]
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      if (left <= len || k === points.length - 2) return { x: a.x + ((b.x - a.x) * left) / len, z: a.z + ((b.z - a.z) * left) / len }
      left -= len
    }
  }
  const middle = line(LANE)
  const length = middle.slice(1).reduce((sum, b, k) => sum + Math.hypot(b.x - middle[k]!.x, b.z - middle[k]!.z), 0)
  return {
    length,
    poseAt(distance, side = LANE) {
      const points = side === LANE ? middle : line(side)
      const [pos, ahead] = [along(points, distance), along(points, distance + LOOKAHEAD)]
      return { pos, heading: Math.atan2(ahead.x - pos.x, ahead.z - pos.z) }
    },
  }
}
