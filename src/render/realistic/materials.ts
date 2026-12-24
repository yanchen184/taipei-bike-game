import * as THREE from 'three'
import type { RealisticAssets, TextureId } from './assets'
import { WINDOWS } from './facade'

/** 套在平面上的 PBR 材質；頂點色為底色 */
function surface(assets: RealisticAssets, name: 'asphalt' | 'paving' | 'concrete' | 'grass' | 'facade-tile' | 'facade-plaster', normalScale: number): THREE.MeshStandardMaterial {
  const t = assets.textures
  return new THREE.MeshStandardMaterial({
    name: `realistic-${name}`,
    map: t[`${name}-color`],
    normalMap: t[`${name}-normal`],
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: t[`${name}-orm`],
    vertexColors: true,
  })
}

/** 以同一張貼圖的低頻取樣調整明暗，大面積路面看不出重複的格子 */
function breakTiling(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float macro = texture2D( map, vMapUv * 0.083 ).g / 0.1 * 0.5 + texture2D( map, vMapUv.yx * 0.031 + 0.37 ).g / 0.1 * 0.5;
      diffuseColor.rgb *= clamp( macro, 0.62, 1.45 );`,
    )
  }
  return material
}

/** 葉片雙面同法線：只看樹冠的整體方向受光，不會一片亮一片暗 */
function foliage(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `float faceDirection = 1.0;
      vec3 normal = normalize( vNormal );
      vec3 nonPerturbedNormal = normal;`,
    )
  }
  return material
}

const LIT = ['#ffd9a0', '#ffe9c4', '#dfeaff'] as const

/** 夜間亮窗：依立面圖塊的窗戶位置畫，一半的窗亮著 */
function windowGlow(): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = 512
  el.height = 256
  const g = el.getContext('2d')!
  g.fillStyle = '#000000'
  g.fillRect(0, 0, el.width, el.height)
  const [sx, sy] = [el.width / 12, el.height / 6.4]
  for (let floor = 0; floor < 2; floor++) {
    WINDOWS.forEach((w, k) => {
      if ((k * 3 + floor * 2) % 5 > 2) return
      g.fillStyle = LIT[(k + floor) % LIT.length]!
      g.fillRect(w.x * sx, el.height - (floor * 3.2 + w.y + w.height) * sy, w.width * sx, w.height * sy)
    })
  }
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

export interface StreetMaterials {
  asphalt: THREE.MeshStandardMaterial
  paving: THREE.MeshStandardMaterial
  concrete: THREE.MeshStandardMaterial
  grass: THREE.MeshStandardMaterial
  facades: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]
  shops: THREE.MeshStandardMaterial
  paint: THREE.MeshStandardMaterial
  grille: THREE.MeshStandardMaterial
  airConditioner: THREE.MeshStandardMaterial
  crown: THREE.MeshStandardMaterial
  bark: THREE.MeshStandardMaterial
  blob: THREE.MeshBasicMaterial
  signs: THREE.MeshStandardMaterial
  scooterRider: THREE.MeshStandardMaterial
}

export function modelTexture(assets: RealisticAssets, id: TextureId): THREE.Texture {
  const texture = assets.textures[id]
  texture.flipY = false
  return texture
}

/** 腳下的柔邊陰影 */
function blobTexture(): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = el.height = 64
  const g = el.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 31)
  fade.addColorStop(0, 'rgba(0,0,0,0.75)')
  fade.addColorStop(0.55, 'rgba(0,0,0,0.38)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(el)
}

export function createMaterials(assets: RealisticAssets, signs: THREE.Texture): StreetMaterials {
  const t = assets.textures
  const glow = windowGlow()
  const facade = (name: 'facade-tile' | 'facade-plaster') => {
    const m = surface(assets, name, 1)
    m.emissiveMap = glow
    m.emissive.set('#ffffff')
    m.emissiveIntensity = 0
    m.envMapIntensity = 1.2
    return m
  }
  return {
    asphalt: breakTiling(surface(assets, 'asphalt', 0.9)),
    paving: surface(assets, 'paving', 0.8),
    concrete: surface(assets, 'concrete', 1),
    grass: surface(assets, 'grass', 1),
    facades: [facade('facade-tile'), facade('facade-plaster')],
    shops: new THREE.MeshStandardMaterial({ name: 'realistic-shops', map: t['shops-color'], roughnessMap: t['shops-orm'], metalnessMap: t['shops-orm'], metalness: 1, emissiveMap: t['shops-color'], emissive: '#ffffff', emissiveIntensity: 0.2, vertexColors: true }),
    paint: new THREE.MeshStandardMaterial({ name: 'realistic-paint', alphaMap: t['paint-wear'], transparent: true, depthWrite: false, roughness: 0.7, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    grille: new THREE.MeshStandardMaterial({ name: 'realistic-grille', color: '#c9cac6', alphaMap: t.grille, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.3, roughness: 0.5 }),
    airConditioner: new THREE.MeshStandardMaterial({ name: 'realistic-ac', map: t['air-conditioner'], roughness: 0.65 }),
    crown: foliage(new THREE.MeshStandardMaterial({ name: 'realistic-crown', color: new THREE.Color(1.75, 1.9, 1.35), map: modelTexture(assets, 'leaves-color'), alphaMap: modelTexture(assets, 'leaves-alpha'), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.9 })),
    bark: new THREE.MeshStandardMaterial({ name: 'realistic-bark', map: modelTexture(assets, 'bark-color'), roughness: 0.95 }),
    signs: new THREE.MeshStandardMaterial({ name: 'realistic-signs', map: signs, emissiveMap: signs, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.45 }),
    scooterRider: new THREE.MeshStandardMaterial({ name: 'realistic-scooter-rider', map: modelTexture(assets, 'scooter-rider-color'), roughness: 0.8 }),
    blob: new THREE.MeshBasicMaterial({ name: 'realistic-blob', map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }),
  }
}
