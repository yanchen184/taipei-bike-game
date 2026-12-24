import { createContext, useContext, type ComponentType, type RefObject } from 'react'
import type * as THREE from 'three'
import type { RealisticAssets } from './assets'
import type { SignAtlas } from './buildings'
import type { CyclistModel } from './cyclistModel'
import type { StreetMaterials } from './materials'
import type { VehicleId, VehicleModel } from './vehicles'
import type { TrialZone } from './zone'

export interface CyclistProps {
  color: string
  rider?: RefObject<THREE.Group | null>
}

/** 寫實街景載入完成後的素材與元件；程式與素材都在第一次使用時才下載 */
export interface Trial {
  zone: TrialZone
  assets: RealisticAssets
  materials: StreetMaterials
  atlas: SignAtlas
  cyclist: CyclistModel
  vehicles: Readonly<Record<VehicleId, VehicleModel>>
  Street: ComponentType
  Sky: ComponentType
  Traffic: ComponentType
  Taxi: ComponentType
  Cyclist: ComponentType<CyclistProps>
}

/** 沒開試做、連線中或素材還沒載完時為 null */
export const TrialContext = createContext<Trial | null>(null)

export function useTrial(): Trial | null {
  return useContext(TrialContext)
}

export function useTrialKit(): Trial {
  const trial = useContext(TrialContext)
  if (!trial) throw new Error('useTrialKit 必須在寫實街景載入後使用')
  return trial
}
