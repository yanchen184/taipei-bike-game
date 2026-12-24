// Rocketbox 骨架的擺姿勢與烘成靜態網格；rider.html 與 walk.html 共用
import * as THREE from 'three'

export const V = (x, y, z) => new THREE.Vector3(x, y, z)
/** 找出骨頭與蒙皮網格，並記住原本的站姿 */
export function rig(g) {
  g.updateMatrixWorld(true)
  const bones = {}, skins = []
  g.traverse((o) => { if (o.isBone) bones[o.name.replace(/^Bip01_?/, '')] = o; if (o.isSkinnedMesh) skins.push(o) })
  const rest = new Map(Object.values(bones).map((b) => [b, { p: b.position.clone(), q: b.quaternion.clone() }]))
  return { g, bones, skins, reset: () => { rest.forEach((r, b) => { b.position.copy(r.p); b.quaternion.copy(r.q) }); g.updateMatrixWorld(true) } }
}
export const at = (b) => b.getWorldPosition(V())
/** 以世界座標的旋轉轉動一根骨頭 */
export function turn(b, q) {
  const parent = b.parent.getWorldQuaternion(new THREE.Quaternion())
  b.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent))
  b.updateWorldMatrix(false, true)
}
export const aim = (b, child, to) => turn(b, new THREE.Quaternion().setFromUnitVectors(at(child).sub(at(b)).normalize(), to.clone().sub(at(b)).normalize()))
/** 兩節骨頭的 IK：end 到 target，中間關節朝 pole */
export function reach(a, b, c, target, pole) {
  const A = at(a), l1 = A.distanceTo(at(b)), l2 = at(b).distanceTo(at(c)), d = Math.min(A.distanceTo(target), (l1 + l2) * 0.998)
  const dir = target.clone().sub(A).normalize(), bend = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
  aim(a, b, A.clone().add(dir.multiplyScalar(l1 * cos)).add(bend.multiplyScalar(l1 * Math.sqrt(1 - cos * cos))))
  aim(b, c, target)
}
export const X = V(1, 0, 0)
export const pitch = (b, angle) => turn(b, new THREE.Quaternion().setFromAxisAngle(X, angle))
export function curl(bones, angle) {
  for (const side of ['L', 'R']) for (const [n, b] of Object.entries(bones)) {
    if (!n.startsWith(`${side}_Finger`) || /Finger0/.test(n)) continue
    const child = b.children.find((c) => c.isBone)
    if (!child) continue
    const along = at(child).sub(at(b)).normalize()
    turn(b, new THREE.Quaternion().setFromAxisAngle(along.cross(V(0, -1, 0)).normalize(), angle))
  }
}
/** 目前姿勢的蒙皮結果，轉成一般網格；keep 依三角形三點的主要骨頭篩選 */
export function bake(model, keep, material) {
  const out = []
  model.skins.forEach((m, k) => {
    m.skeleton.update()
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, J = g.attributes.skinIndex, W = g.attributes.skinWeight
    const p = [], n = [], v = V(), w = V(), I = g.index.array, main = (i) => {
      let best = 0
      for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, best)) best = c
      return m.skeleton.bones[J.getComponent(i, best)].name.replace(/^Bip01_?/, '')
    }
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld)
      w.fromBufferAttribute(P, i).addScaledVector(V().fromBufferAttribute(N, i), 0.001); m.applyBoneTransform(i, w); w.applyMatrix4(m.matrixWorld).sub(v).normalize()
      p.push(...v.toArray()); n.push(...w.toArray())
    }
    const idx = []
    for (let i = 0; i < I.length; i += 3) if (keep(main(I[i]), main(I[i + 1]), main(I[i + 2]))) idx.push(I[i], I[i + 1], I[i + 2])
    if (!idx.length) return
    const head = m.material.name.endsWith('head'), uv = []
    for (let i = 0; i < U.count; i++) uv.push((U.getX(i) + (head ? 1 : 0)) / 2, U.getY(i))
    out.push({ p, n, uv, idx })
  })
  const P = [], N = [], U = [], I = []
  for (const o of out) { const s = P.length / 3; for (const [a, b] of [[P, o.p], [N, o.n], [U, o.uv]]) for (const x of b) a.push(x); for (const i of o.idx) I.push(i + s) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I)
  return new THREE.Mesh(g, material)
}
/** 左半身體、右半頭 */
export async function sheet(body, head) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024
  const g = c.getContext('2d'); g.fillRect(0, 0, 2048, 1024); g.drawImage(body, 0, 0); if (head) g.drawImage(head, 1024, 0)
  return c
}
export const post = (name, body) => fetch(`/out/${name}`, { method: 'POST', body })
export const png = (c) => new Promise((r) => c.toBlob(r))
