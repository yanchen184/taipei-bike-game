import type { CityMap } from '../../sim/types'
import { signOf } from '../city/Buildings'
import { loadRealisticAssets } from './assets'
import { createSignAtlas } from './buildings'
import type { Trial } from './context'
import { Cyclist } from './Cyclist'
import { createCyclistModel } from './cyclistModel'
import { createMaterials } from './materials'
import { Sky } from './Sky'
import { Street } from './Street'
import { Taxi, Traffic } from './Traffic'
import { createVehicles } from './vehicles'
import { trialZone } from './zone'

export async function loadTrial(city: CityMap): Promise<Trial> {
  const assets = await loadRealisticAssets()
  const names = new Set(city.buildings.flatMap((b) => signOf(b)?.text ?? []))
  const atlas = createSignAtlas([...names])
  return { zone: trialZone(city), assets, atlas, materials: createMaterials(assets, atlas.texture), vehicles: createVehicles(assets), cyclist: createCyclistModel(assets), Street, Sky, Traffic, Taxi, Cyclist }
}
