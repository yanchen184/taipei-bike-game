import type * as THREE from 'three'
import type { CityMap } from '../../sim/types'
import { signOf } from '../city/Buildings'
import { buildBuildings, createSignAtlas, type BuildingGeometry } from './buildings'
import { buildGround, type GroundGeometry } from './ground'

/** 建築每幾個街廓見方合成一塊：看不到的整塊不畫 */
const CHUNK = 2

/** 一座城市的寫實地面與建築；各級畫質共用 */
export interface StreetGeometry {
  ground: GroundGeometry
  chunks: readonly BuildingGeometry[]
  signs: THREE.Texture
}

const cache = new WeakMap<CityMap, StreetGeometry>()

export function streetGeometry(city: CityMap): StreetGeometry {
  const cached = cache.get(city)
  if (cached) return cached
  const atlas = createSignAtlas([...new Set(city.buildings.flatMap((b) => signOf(b)?.text ?? []))])
  const blockOf = new Map(city.buildings.map((b) => [b, city.blocks.find(({ rect: r }) => b.footprint.minX >= r.minX && b.footprint.minZ >= r.minZ && b.footprint.maxX <= r.maxX && b.footprint.maxZ <= r.maxZ)!]))
  const keys = [...new Set(city.blocks.map((b) => `${Math.floor(b.i / CHUNK)}-${Math.floor(b.j / CHUNK)}`))]
  const chunks = keys.map((key) =>
    buildBuildings(
      city.buildings.filter((b) => {
        const { i, j } = blockOf.get(b)!
        return `${Math.floor(i / CHUNK)}-${Math.floor(j / CHUNK)}` === key
      }),
      atlas,
    ),
  )
  const built = { ground: buildGround(city), chunks, signs: atlas.texture }
  cache.set(city, built)
  return built
}
