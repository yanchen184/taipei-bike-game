import { createContext, useContext, type ComponentType, type RefObject } from 'react'
import type * as THREE from 'three'
import type { RealisticAssets } from './assets'
import type { CyclistModel } from './cyclistModel'
import type { StreetMaterials } from './materials'
import type { Tier } from './quality'
import type { StreetGeometry } from './streetGeometry'
import type { VehicleId, VehicleModel } from './vehicles'

export interface CyclistProps {
  color: string
  rider?: RefObject<THREE.Group | null>
}

/** 寫實街景載入完成後的素材與元件；程式與素材都在第一次使用時才下載 */
export interface RealisticKit {
  tier: Tier
  assets: RealisticAssets
  materials: StreetMaterials
  street: StreetGeometry
  cyclist: CyclistModel
  vehicles: Readonly<Record<VehicleId, VehicleModel>>
  Street: ComponentType
  Sky: ComponentType
  Traffic: ComponentType
  Taxi: ComponentType
  Cyclist: ComponentType<CyclistProps>
  Walker: ComponentType<{ color: string }>
  /** 換畫質後釋放這一級的材質 */
  dispose(): void
}

/** 選了原本的畫面或素材還沒載完時為 null */
export const RealisticContext = createContext<RealisticKit | null>(null)

export function useRealistic(): RealisticKit | null {
  return useContext(RealisticContext)
}

export function useRealisticKit(): RealisticKit {
  const kit = useContext(RealisticContext)
  if (!kit) throw new Error('useRealisticKit 必須在寫實街景載入後使用')
  return kit
}
