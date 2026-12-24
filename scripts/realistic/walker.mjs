// 把 bake.mjs walk 烘出的走路姿勢減面，輸出成遊戲用的 walker.glb。
// 用法：node scripts/realistic/walker.mjs <walker-raw.glb> <輸出資料夾> <含 gltf-transform、meshoptimizer 的 node_modules>
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

const [, , RAW, OUT, MODULES] = process.argv
const TRIANGLES = 1500
const need = createRequire(path.resolve(MODULES, 'x.js'))
const { Document, NodeIO } = need('@gltf-transform/core')
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions')
const { meshopt } = need('@gltf-transform/functions')
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const poses = (await io.read(RAW)).getRoot().listNodes().filter((n) => n.getMesh()).map((n) => {
  const p = n.getMesh().listPrimitives()[0]
  const array = (name) => p.getAttribute(name).getArray()
  return { name: n.getName(), P: array('POSITION'), N: array('NORMAL'), T: array('TEXCOORD_0'), I: Uint32Array.from(p.getIndices().getArray()) }
})
// 每一格的頂點順序相同，減面結果共用，切換時輪廓才不會跳
const first = poses[0]
const attributes = new Float32Array((first.P.length / 3) * 5)
for (let i = 0; i < first.P.length / 3; i++) attributes.set([...first.N.subarray(i * 3, i * 3 + 3), ...first.T.subarray(i * 2, i * 2 + 2)], i * 5)
const [reduced] = MeshoptSimplifier.simplifyWithAttributes(first.I, first.P, 3, attributes, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, TRIANGLES * 3, 0.05)
const used = [...new Set(reduced)]
const slot = new Map(used.map((v, k) => [v, k]))
const take = (a, n) => Float32Array.from(used.flatMap((v) => [...a.subarray(v * n, v * n + n)]))

const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene()
const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
const indices = accessor('SCALAR', reduced.map((v) => slot.get(v)))
const uv = accessor('VEC2', take(first.T, 2))
for (const { name, P, N } of poses) {
  const prim = doc.createPrimitive().setIndices(indices).setAttribute('POSITION', accessor('VEC3', take(P, 3))).setAttribute('NORMAL', accessor('VEC3', take(N, 3))).setAttribute('TEXCOORD_0', uv)
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }))
const bytes = await io.writeBinary(doc)
await writeFile(path.join(OUT, 'walker.glb'), bytes)
console.log(`walker ${Math.round(bytes.length / 1024)} KB`, poses.length, '格', reduced.length / 3, '面')
