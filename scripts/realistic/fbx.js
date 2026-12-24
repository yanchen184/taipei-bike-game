import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rig } from './pose.js'

/** 讀 Rocketbox 的 FBX，換算成公尺與 glTF 的 UV 方向 */
export async function loadFbx(url) {
  const g = await new FBXLoader().loadAsync(url)
  g.scale.setScalar(0.01)
  g.updateMatrixWorld(true)
  const man = rig(g)
  /** 檔案裡有多個網格時只留頂點最多的；同材質的面分散在好幾段，合成一份。UV 上下翻成 glTF 的方向 */
  const vertices = (m) => m.geometry.attributes.position.count
  const body = man.skins.reduce((a, m) => (vertices(m) > vertices(a) ? m : a))
  const materials = [body.material].flat(), { attributes } = body.geometry
  const groups = body.geometry.groups.length ? body.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]
  for (let i = 0; i < attributes.uv.count; i++) attributes.uv.setY(i, 1 - attributes.uv.getY(i))
  const split = materials.flatMap((material, index) => {
    const own = groups.filter((r) => r.materialIndex === index)
    if (!own.length || material.name.endsWith('opacity')) return []
    const part = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
      const { array, itemSize, constructor: Attribute } = attributes[name]
      const values = own.flatMap((r) => [...array.slice(r.start * itemSize, Math.min(vertices(body), r.start + r.count) * itemSize)])
      part.setAttribute(name, new Attribute(new array.constructor(values), itemSize))
    }
    const mesh = new THREE.SkinnedMesh(mergeVertices(part, 1e-3), material)
    mesh.bind(body.skeleton, body.bindMatrix); mesh.matrixWorld.copy(body.matrixWorld); mesh.bindMatrixInverse.copy(body.matrixWorld).invert()
    return [mesh]
  })
  man.skins.splice(0, man.skins.length, ...split)
  return man
}
