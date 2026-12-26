import * as THREE from 'three'

export interface SceneSurfaces {
  /** 可見 mesh 綁定的貼圖名稱（TextureName） */
  maps: string[]
  /** 可見 mesh 上 emissiveIntensity > 0 的具名材質 */
  glowing: string[]
}

type ProbedMaterial = THREE.Material & { map?: THREE.Texture | null; emissiveIntensity?: number }

/** 走訪場景中可見的 mesh，列出實際畫出來的貼圖與發光材質 */
export function sceneSurfaces(scene: THREE.Object3D): SceneSurfaces {
  const maps = new Set<string>()
  const glowing = new Set<string>()
  scene.traverseVisible((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const materials: ProbedMaterial[] = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of materials) {
      if (m.map?.name) maps.add(m.map.name)
      if (m.name && (m.emissiveIntensity ?? 0) > 0) glowing.add(m.name)
    }
  })
  return { maps: [...maps].sort(), glowing: [...glowing].sort() }
}

/** 太陽最近一次畫的陰影貼圖有沒有涵蓋地面上這一點；沒有陰影時為 false */
export function shadowCovers(scene: THREE.Object3D, x: number, z: number): boolean {
  let covered = false
  scene.traverse((o) => {
    if (!(o instanceof THREE.DirectionalLight) || !o.castShadow || !o.shadow.map) return
    const { x: u, y: v } = new THREE.Vector3(x, 0, z).applyMatrix4(o.shadow.matrix)
    covered ||= u > 0 && u < 1 && v > 0 && v < 1
  })
  return covered
}
