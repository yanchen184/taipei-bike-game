import type * as THREE from 'three'

/** BoxGeometry 的六面併成左右、上下、前後三組（材質索引 0、2、4），每組兩面用同一份材質，繪圖次數減半 */
export function pairFaces(box: THREE.BoxGeometry): THREE.BoxGeometry {
  box.clearGroups()
  for (const k of [0, 2, 4]) box.addGroup(k * 6, 12, k)
  return box
}
