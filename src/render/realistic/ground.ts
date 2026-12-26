import type * as THREE from 'three'
import { BLOCK_SIZE, SIDEWALK } from '../../sim/city'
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

  // 路邊禁停紅線
  for (const block of city.blocks) {
    for (const side of SIDES) {
      const [p, q] = [frontagePoint(block.rect, side, 1, SIDEWALK + 0.06), frontagePoint(block.rect, side, BLOCK_SIZE - 1, SIDEWALK + 0.18)]
      paint.floor(Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z), PAINT_Y, WEAR_TILE, RED)
    }
  }
  return { viaduct: buildViaduct(city), asphalt: asphalt.build(), paving: paving.build(), grass: grass.build(), curb: curb.build(), paint: paint.build() }
}
