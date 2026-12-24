import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { ModelPart, RealisticAssets } from './assets'
import { fitMaterial, modelTexture, type StreetMaterial } from './materials'
import type { TierSpec } from './quality'

/** 踩踏動作的張數；第 k 張對應曲柄角度 2πk/24 */
export const PHASES = 24
/** 五通軸：曲柄旋轉中心 */
export const CRANK: readonly [number, number, number] = [0, 0.295, -0.03]
/** 走路動作的張數；一圈左右各一步 */
export const WALK_PHASES = 12
const HELMET = [0, 1.64, 0.27] as const

/** surface 屬性：這個頂點用哪種表面 */
const BIKE = 0
const FRAME = 1
const BODY = 2
const HARD_HAT = 3

export interface CyclistModel {
  bike: THREE.BufferGeometry
  crank: THREE.BufferGeometry
  upper: THREE.BufferGeometry
  legs: readonly THREE.BufferGeometry[]
  stand: THREE.BufferGeometry
  walk: readonly THREE.BufferGeometry[]
}

function withSurface(geometry: THREE.BufferGeometry, surface: number): THREE.BufferGeometry {
  const out = geometry.clone()
  const count = out.getAttribute('position').count
  if (!out.hasAttribute('uv')) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  return out.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(count).fill(surface), 1))
}

export function createCyclistModel({ models: { bicycle, rider, helmet, walker } }: RealisticAssets): CyclistModel {
  const of = (parts: ReadonlyMap<string, ModelPart>, name: string) => parts.get(name)!.geometry
  return {
    bike: mergeGeometries([withSurface(of(bicycle, 'paint'), FRAME), withSurface(of(bicycle, 'rest'), BIKE)]),
    crank: withSurface(of(bicycle, 'crank'), BIKE).translate(-CRANK[0], -CRANK[1], -CRANK[2]),
    upper: mergeGeometries([withSurface(of(rider, 'torso'), BODY), withSurface(of(helmet, 'paint'), HARD_HAT).translate(...HELMET)]),
    legs: Array.from({ length: PHASES }, (_, k) => withSurface(of(rider, `legs-${String(k).padStart(2, '0')}`), BODY)),
    stand: withSurface(of(walker, 'stand'), BODY),
    walk: Array.from({ length: WALK_PHASES }, (_, k) => withSurface(of(walker, `walk-${String(k).padStart(2, '0')}`), BODY)),
  }
}

/** 一位選手的車、身體、安全帽、走路時的人物共用一份材質；color 只染車架與車衣（遮罩內） */
export function cyclistMaterial(assets: RealisticAssets, color: string, spec: TierSpec): StreetMaterial {
  const material = assets.models.bicycle.get('rest')!.material.clone()
  material.name = 'realistic-cyclist'
  material.color.set(color)
  const kitMap = { value: modelTexture(assets, 'rider-color') }
  const kitMask = { value: modelTexture(assets, 'rider-mask') }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { kitMap, kitMask })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float surface;\nvarying float vSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D kitMap;\nuniform sampler2D kitMask;\nvarying float vSurface;')
      .replace(
        '#include <map_fragment>',
        `vec3 kit = texture2D( kitMap, vMapUv ).rgb;
        vec3 body = mix( kit, kit * diffuse, texture2D( kitMask, vMapUv ).r );
        vec3 bike = texture2D( map, vMapUv ).rgb;
        diffuseColor.rgb = vSurface > 2.5 ? vec3( 0.9 ) : vSurface > 1.5 ? body : vSurface > 0.5 ? diffuse : bike;`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif ( vSurface > 0.5 ) roughnessFactor = vSurface > 1.5 && vSurface < 2.5 ? 0.75 : 0.3;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( vSurface > 0.5 ) metalnessFactor = vSurface < 1.5 ? 0.35 : 0.0;')
  }
  return fitMaterial(material, spec)
}
