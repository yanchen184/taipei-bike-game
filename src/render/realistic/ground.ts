import type * as THREE from 'three'
import { BLOCK_SIZE, ROAD_WIDTH, SIDEWALK } from '../../sim/city'
import type { CityMap } from '../../sim/types'
import { crosswalks, roadMarkings } from '../city/Ground'
import { DECK_THICKNESS, DECK_WIDTH } from '../city/Mrt'
import { SIDEWALK_HEIGHT } from '../city/heights'
import type { Placement } from '../Instanced'
import { GeometryBuilder } from './builder'
import { SIDES, frontagePoint } from '../../sim/parked'

const ASPHALT_TILE = 5
const PAVING_TILE = 2.4
const GRASS_TILE = 2.5
const WEAR_TILE = 3.5
const VIADUCT_TILE = 3
const CURB = 0.18
/** 蓋在原本的柏油上方；標線材質另外用 polygonOffset 疊在上面 */
const ROAD_Y = 0.02
const PAINT_Y = 0.028
const LAWN = '#e2dc8e'
const WHITE = '#d9d9d2'
const YELLOW = '#d99a1c'
const RED = '#b3261e'
const PATCH = '#2b2a29'
const MANHOLE = '#4a4742'

export interface GroundGeometry {
  asphalt: THREE.BufferGeometry
  paving: THREE.BufferGeometry
  grass: THREE.BufferGeometry
  curb: THREE.BufferGeometry
  paint: THREE.BufferGeometry
  /** 高架捷運的橋面與橋墩 */
  viaduct: THREE.BufferGeometry
}

function paintMark(g: GeometryBuilder, p: Placement, color: string): void {
  g.floor(p.x - p.sx / 2, p.z - p.sz / 2, p.x + p.sx / 2, p.z + p.sz / 2, PAINT_Y, WEAR_TILE, color)
}

/** 可重現的 0–1 亂數 */
function scatter(k: number): number {
  const s = Math.sin(k * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}

function buildViaduct({ mrt, roads, size }: CityMap): THREE.BufferGeometry {
  const out = new GeometryBuilder()
  const center = roads.find((r) => r.id === mrt.roadId)!.center
  const half = DECK_WIDTH / 2
  out.box(center - half, 0, center + half, size, mrt.height, mrt.height + DECK_THICKNESS, VIADUCT_TILE)
  out.quad([[center - half, mrt.height, 0], [center + half, mrt.height, 0], [center + half, mrt.height, size], [center - half, mrt.height, size]], [0, 0, DECK_WIDTH / VIADUCT_TILE, size / VIADUCT_TILE], '#a9a7a1')
  for (const p of mrt.pillars) out.box(p.minX, p.minZ, p.maxX, p.maxZ, 0, mrt.height, VIADUCT_TILE)
  return out.build()
}

export function buildGround(city: CityMap): GroundGeometry {
  const [asphalt, paving, grass, curb, paint] = Array.from({ length: 5 }, () => new GeometryBuilder()) as [GeometryBuilder, GeometryBuilder, GeometryBuilder, GeometryBuilder, GeometryBuilder]
  const step = 40
  for (let x = 0; x < city.size; x += step) for (let z = 0; z < city.size; z += step) asphalt.floor(x, z, Math.min(city.size, x + step), Math.min(city.size, z + step), ROAD_Y, ASPHALT_TILE)

  for (const block of city.blocks) {
    const r = block.rect
    const [x0, z0, x1, z1] = [r.minX - SIDEWALK, r.minZ - SIDEWALK, r.maxX + SIDEWALK, r.maxZ + SIDEWALK]
    curb.box(x0, z0, x1, z1, 0, SIDEWALK_HEIGHT, 2, '#c4c2bb')
    paving.floor(x0 + CURB, z0 + CURB, x1 - CURB, z1 - CURB, SIDEWALK_HEIGHT + 0.012, PAVING_TILE)
    if (block.kind === 'park') grass.floor(r.minX, r.minZ, r.maxX, r.maxZ, SIDEWALK_HEIGHT + 0.03, GRASS_TILE, LAWN)
  }

  const marks = roadMarkings(city)
  marks.white.forEach((p) => paintMark(paint, p, WHITE))
  marks.yellow.forEach((p) => paintMark(paint, p, YELLOW))
  crosswalks(city).forEach((p) => paintMark(paint, p, WHITE))

  const lane = ROAD_WIDTH / 2 - SIDEWALK
  const frontages = city.blocks.flatMap((block) => SIDES.map((side) => ({ block, side })))
  frontages.forEach(({ block, side }, k) => {
    const strip = (a0: number, a1: number, o0: number, o1: number, color: string) => {
      const [p, q] = [frontagePoint(block.rect, side, a0, o0), frontagePoint(block.rect, side, a1, o1)]
      paint.floor(Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z), PAINT_Y, WEAR_TILE, color)
    }
    strip(1, BLOCK_SIZE - 1, SIDEWALK + 0.06, SIDEWALK + 0.18, RED)
    for (let n = 0; n < 2; n++) {
      const seed = k * 10 + n
      const a = 4 + scatter(seed) * (BLOCK_SIZE - 16)
      const o = SIDEWALK + 0.6 + scatter(seed + 0.3) * (lane - 3.4)
      strip(a, a + 2 + scatter(seed + 0.6) * 7, o, o + 0.9 + scatter(seed + 0.8) * 1.2, PATCH)
      const m = 3 + scatter(seed + 0.45) * (BLOCK_SIZE - 6)
      strip(m, m + 0.62, o + 1.4, o + 2.02, MANHOLE)
    }
  })
  return { viaduct: buildViaduct(city), asphalt: asphalt.build(), paving: paving.build(), grass: grass.build(), curb: curb.build(), paint: paint.build() }
}
