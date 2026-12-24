import { memo, useMemo } from 'react'
import type { CityMap, Vec2 } from '../../sim/types'
import { Buildings } from './Buildings'
import { Ground } from './Ground'
import { Mrt } from './Mrt'
import { Props } from './Props'
import { Signs } from './Signs'
import { Skyline } from './Skyline'

/** 寫實街景開啟時，超過這個距離（m）的路名牌不畫 */
const SIGN_DISTANCE = 110

interface Area {
  contains(p: Vec2): boolean
}

/** 去掉 area 內的街廓、建築與街道物件；地標塔樓保留 */
function outside(city: CityMap, area: Area): CityMap {
  return {
    ...city,
    blocks: city.blocks.filter((b) => !area.contains({ x: (b.rect.minX + b.rect.maxX) / 2, z: (b.rect.minZ + b.rect.maxZ) / 2 })),
    buildings: city.buildings.filter((b) => b.kind === 'tower' || !area.contains({ x: b.footprint.minX, z: b.footprint.minZ })),
    props: city.props.filter((p) => !area.contains(p.pos)),
  }
}

/** 城市中不會動的部分；city 不變就不重繪。except 是由寫實街景取代的範圍 */
export const CityStatic = memo(function CityStatic({ city, except }: { city: CityMap; except: Area | null }) {
  const rest = useMemo(() => (except ? outside(city, except) : city), [city, except])
  return (
    <group>
      <Ground city={rest} except={except} />
      <Buildings buildings={rest.buildings} signs={!except} />
      <Props props={rest.props} />
      <Mrt city={city} />
      <Signs signs={city.signs} within={except ? SIGN_DISTANCE : Infinity} />
      <Skyline size={city.size} />
    </group>
  )
})
