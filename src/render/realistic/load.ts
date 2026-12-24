import * as THREE from 'three'
import type { CityMap } from '../../sim/types'
import { loadRealisticAssets } from './assets'
import type { RealisticKit } from './context'
import { Cyclist } from './Cyclist'
import { createCyclistModel } from './cyclistModel'
import { createMaterials } from './materials'
import { TIER_SPECS, type Tier } from './quality'
import { Sky } from './Sky'
import { Street } from './Street'
import { streetGeometry } from './streetGeometry'
import { Taxi, Traffic } from './Traffic'
import { createVehicles } from './vehicles'
import { Walker } from './Walker'

export async function loadKit(city: CityMap, tier: Tier): Promise<RealisticKit> {
  const spec = TIER_SPECS[tier]
  const assets = await loadRealisticAssets(spec)
  const street = streetGeometry(city)
  const materials = createMaterials(assets, street.signs, spec)
  const vehicles = createVehicles(assets, spec)
  const dispose = () => {
    const all = [...Object.values(materials).flat(), ...Object.values(vehicles).map((v) => v.material)]
    all.forEach((m) => {
      if (m instanceof THREE.Material) m.dispose()
    })
  }
  return { tier, assets, street, materials, vehicles, cyclist: createCyclistModel(assets), Street, Sky, Traffic, Taxi, Cyclist, Walker, dispose }
}
