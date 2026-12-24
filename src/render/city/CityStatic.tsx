import { memo, useMemo } from 'react'
import type { CityMap } from '../../sim/types'
import { Buildings } from './Buildings'
import { Ground, Outskirts } from './Ground'
import { Mrt } from './Mrt'
import { ParkedBoxes, Props } from './Props'
import { Signs } from './Signs'
import { Skyline } from './Skyline'

/** 寫實街景開啟時，超過這個距離（m）的路名牌不畫 */
const SIGN_DISTANCE = 110

/** 城市中不會動的部分；city 不變就不重繪。realistic 時地面、建築與街道物件由寫實街景畫，這裡只留塔樓、捷運站、路名牌與遠景 */
export const CityStatic = memo(function CityStatic({ city, realistic }: { city: CityMap; realistic: boolean }) {
  const towers = useMemo(() => city.buildings.filter((b) => b.kind === 'tower'), [city])
  return (
    <group>
      {realistic ? (
        <>
          <Outskirts city={city} />
          <Buildings buildings={towers} />
        </>
      ) : (
        <>
          <Ground city={city} />
          <Buildings buildings={city.buildings} />
          <Props props={city.props} />
          <ParkedBoxes parked={city.parked} />
        </>
      )}
      <Mrt city={city} structure={!realistic} />
      <Signs signs={city.signs} within={realistic ? SIGN_DISTANCE : Infinity} />
      <Skyline size={city.size} />
    </group>
  )
})
