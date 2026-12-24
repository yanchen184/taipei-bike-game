import { rect, rectsOverlap } from './collide'
import type { Block, Parked, ParkedKind, Rect, Side, Vec2 } from './types'

export const SIDES: readonly Side[] = ['n', 's', 'w', 'e']
/** 朝馬路的方向（前進方向 = (sin h, cos h)） */
export const OUTWARD: Record<Side, number> = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }

/** 臨街面上的一點：along 為沿街位置（由座標小往大），out 為街廓邊緣往馬路方向的距離 */
export function frontagePoint(r: Rect, side: Side, along: number, out: number): Vec2 {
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

/**
 * 每一面路邊的停放位置：路口兩端各留 15 m（AI 完賽後停車的地方），
 * 避開行道樹與路燈，中間留缺口讓行人走進騎樓。全部停在 2 m 寬的人行道內，不佔車道
 */
const SCOOTER_GAP = 0.78
const SPOTS: readonly { kind: ParkedKind; along: number; out: number }[] = [
  ...[15.9, 26.2, 40.8].flatMap((start) => Array.from({ length: 4 }, (_, k) => ({ kind: 'scooter' as const, along: start + k * SCOOTER_GAP, out: 0.75 }))),
  { kind: 'car', along: 21.3, out: 0.8 },
  { kind: 'car', along: 37.8, out: 0.8 },
  { kind: 'cart', along: 31.6, out: 0.8 },
  { kind: 'box', along: 33.6, out: 0.7 },
]
/** 碰撞範圍：沿街方向的一半，以及往馬路方向的起訖；靠騎樓側留出門口的通道 */
const EXTENT: Record<ParkedKind, { half: number; from: number; to: number }> = {
  car: { half: 2.2, from: 0.36, to: 1.7 },
  scooter: { half: SCOOTER_GAP / 2, from: 0.36, to: 1.6 },
  cart: { half: 0.9, from: 0.36, to: 1.4 },
  box: { half: 0.5, from: 0.36, to: 0.95 },
}

/** 可重現的 0–1 亂數 */
function roll(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function occurs(kind: ParkedKind, block: Block, side: Side, luck: number): boolean {
  const street = block.i * 7 + block.j * 13 + SIDES.indexOf(side)
  switch (kind) {
    case 'car':
      return luck >= 0.15
    case 'scooter':
      return true
    case 'cart':
      return block.kind === 'shops' ? street % 3 !== 0 : street % 3 === 0
    case 'box':
      return street % 2 === 0
  }
}

/** 每條街路邊停放的汽車、機車、攤販車與變電箱；keepOut 內不放 */
export function buildParked(blocks: readonly Block[], keepOut: Rect): Parked[] {
  return blocks.flatMap((block) =>
    SIDES.flatMap((side) =>
      SPOTS.flatMap(({ kind, along, out }): Parked[] => {
        const pos = frontagePoint(block.rect, side, along, out)
        const luck = roll(pos.x, pos.z)
        const { half, from, to } = EXTENT[kind]
        const [a, b] = [frontagePoint(block.rect, side, along - half, from), frontagePoint(block.rect, side, along + half, to)]
        const footprint = rect(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z))
        if (!occurs(kind, block, side, luck) || rectsOverlap(footprint, keepOut)) return []
        return [{ kind, pos, heading: kind === 'car' ? OUTWARD[side] - Math.PI / 2 : OUTWARD[side], luck, rect: footprint }]
      }),
    ),
  )
}
