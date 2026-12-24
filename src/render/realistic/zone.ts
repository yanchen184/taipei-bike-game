import { ROAD_WIDTH } from '../../sim/city'
import { generateCourse } from '../../sim/course'
import type { Block, CityMap, Rect, Side, Vec2 } from '../../sim/types'

/** 試做路段：單人第一局起點開始的 5 個路段，每段 76 m */
export const TRIAL_SEGMENTS = 5

/** 街廓面向試做路段的一邊；along 0–BLOCK_SIZE 由座標小往大 */
export interface Frontage {
  block: Block
  side: Side
  /** 第幾段路 */
  segment: number
}

export interface TrialZone {
  /** 換成寫實地面與建築的範圍（含周圍道路） */
  rect: Rect
  blocks: readonly Block[]
  frontages: readonly Frontage[]
  contains(p: Vec2): boolean
}

const HALF_ROAD = ROAD_WIDTH / 2

/** 街廓的哪一邊緊鄰 a–b 這段路；不相鄰時為 null */
function sideFacing(block: Block, a: Vec2, b: Vec2): Side | null {
  const r = block.rect
  const alongX = a.z === b.z
  const mid = alongX ? (a.x + b.x) / 2 : (a.z + b.z) / 2
  const [lo, hi] = alongX ? [r.minX, r.maxX] : [r.minZ, r.maxZ]
  if (mid < lo || mid > hi) return null
  const line = alongX ? a.z : a.x
  if (line === (alongX ? r.minZ : r.minX) - HALF_ROAD) return alongX ? 'n' : 'w'
  if (line === (alongX ? r.maxZ : r.maxX) + HALF_ROAD) return alongX ? 's' : 'e'
  return null
}

export function trialZone(city: CityMap): TrialZone {
  const nodes = generateCourse(city, 1).nodes.slice(0, TRIAL_SEGMENTS + 1)
  const touches = (r: Rect) =>
    nodes.some((n) => n.x >= r.minX - HALF_ROAD && n.x <= r.maxX + HALF_ROAD && n.z >= r.minZ - HALF_ROAD && n.z <= r.maxZ + HALF_ROAD)
  const near = city.blocks.filter((b) => touches(b.rect)).map((b) => b.rect)
  const bounds: Rect = {
    minX: Math.min(...near.map((r) => r.minX)) - ROAD_WIDTH,
    minZ: Math.min(...near.map((r) => r.minZ)) - ROAD_WIDTH,
    maxX: Math.max(...near.map((r) => r.maxX)) + ROAD_WIDTH,
    maxZ: Math.max(...near.map((r) => r.maxZ)) + ROAD_WIDTH,
  }
  const contains = (p: Vec2) => p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ
  const blocks = city.blocks.filter((b) => contains({ x: b.rect.minX, z: b.rect.minZ }) && contains({ x: b.rect.maxX, z: b.rect.maxZ }))
  const frontages = nodes.slice(1).flatMap((b, segment) =>
    blocks.flatMap((block): Frontage[] => {
      const side = sideFacing(block, nodes[segment]!, b)
      return side ? [{ block, side, segment }] : []
    }),
  )
  return { rect: bounds, blocks, frontages, contains }
}

/** 臨街面上的一點：along 為沿街位置，out 為街廓邊緣往馬路方向的距離 */
export function frontagePoint({ block, side }: Pick<Frontage, 'block' | 'side'>, along: number, out: number): Vec2 {
  const r = block.rect
  switch (side) {
    case 'n':
      return { x: r.minX + along, z: r.minZ - out }
    case 's':
      return { x: r.minX + along, z: r.maxZ + out }
    case 'w':
      return { x: r.minX - out, z: r.minZ + along }
    case 'e':
      return { x: r.maxX + out, z: r.minZ + along }
  }
}

/** 朝馬路的方向（前進方向 = (sin h, cos h)） */
export const OUTWARD: Record<Side, number> = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }

