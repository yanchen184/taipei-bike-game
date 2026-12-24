import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { ModelPart, RealisticAssets } from './assets'
import { fitMaterial, type StreetMaterial } from './materials'
import type { TierSpec } from './quality'

export const CAR_MODELS = ['car-sedan', 'car-suv', 'car-hatch'] as const
export type VehicleId = (typeof CAR_MODELS)[number] | 'scooter'

/** 烤漆與其餘部位合成一個幾何，一台車只畫一次 */
export interface VehicleModel {
  near: THREE.BufferGeometry
  far: THREE.BufferGeometry
  material: StreetMaterial
}

/** paint 屬性：1 = 烤漆（套用每台車的顏色）、0 = 其餘部位（用貼圖） */
function withPaint(geometry: THREE.BufferGeometry, paint: number): THREE.BufferGeometry {
  const out = geometry.clone()
  const count = out.getAttribute('position').count
  if (!out.hasAttribute('uv')) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  return out.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(count).fill(paint), 1))
}

function vehicleMaterial(rest: THREE.MeshStandardMaterial, paint: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = rest.clone()
  material.name = 'realistic-vehicle'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paintSurface = { value: new THREE.Vector2(paint.roughness, paint.metalness) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;\nvarying float vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 paintSurface;\nvarying float vPaint;')
      .replace('#include <map_fragment>', 'if ( vPaint < 0.5 ) diffuseColor *= texture2D( map, vMapUv );')
      .replace('#include <color_fragment>', '#ifdef USE_COLOR\nif ( vPaint > 0.5 ) diffuseColor.rgb *= vColor.rgb;\n#endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif ( vPaint > 0.5 ) roughnessFactor = paintSurface.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( vPaint > 0.5 ) metalnessFactor = paintSurface.y;')
  }
  return material
}

function vehicleModel(parts: ReadonlyMap<string, ModelPart>, spec: TierSpec): VehicleModel {
  const merged = (suffix: string) => mergeGeometries([withPaint(parts.get(`paint${suffix}`)!.geometry, 1), withPaint(parts.get(`rest${suffix}`)!.geometry, 0)])
  return { near: merged(''), far: merged('-far'), material: fitMaterial(vehicleMaterial(parts.get('rest')!.material, parts.get('paint')!.material), spec) }
}

export function createVehicles({ models }: RealisticAssets, spec: TierSpec): Record<VehicleId, VehicleModel> {
  return {
    'car-sedan': vehicleModel(models['car-sedan'], spec),
    'car-suv': vehicleModel(models['car-suv'], spec),
    'car-hatch': vehicleModel(models['car-hatch'], spec),
    scooter: vehicleModel(models.scooter, spec),
  }
}
