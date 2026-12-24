// 把 docs/realistic-assets.md 列出的 CC BY 模型減面、合併材質，輸出成遊戲用的 glb。
// 用法：node scripts/realistic/models.mjs <原始檔資料夾> <輸出資料夾> <含 gltf-transform、sharp、meshoptimizer 的 node_modules>
import { createRequire } from 'node:module'
import path from 'node:path'

const [, , SRC, OUT, MODULES] = process.argv
const need = createRequire(path.resolve(MODULES, 'x.js'))
const { Document, NodeIO } = need('@gltf-transform/core')
const { ALL_EXTENSIONS, EXTTextureWebP } = need('@gltf-transform/extensions')
const { meshopt, getBounds, prune } = need('@gltf-transform/functions')
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer')
const sharp = need('sharp')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const CELL = 256

/** 讀出每個三角形：位置、法線、UV（世界座標） */
async function readTriangles(file) {
  const doc = await io.read(path.join(SRC, 'glb', `${file}.glb`))
  const tris = []
  let meshIndex = 0
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = node.getWorldMatrix()
    const flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0
    for (const prim of mesh.listPrimitives()) {
      const [P, N, T] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => prim.getAttribute(k))
      const index = prim.getIndices()?.getArray() ?? Uint32Array.from({ length: P.getCount() }, (_, k) => k)
      const vertex = (i) => {
        const p = P.getElement(i, []), n = N ? N.getElement(i, []) : [0, 1, 0], t = T ? T.getElement(i, []) : [0, 0]
        const wn = [0, 1, 2].map((r) => m[r] * n[0] + m[4 + r] * n[1] + m[8 + r] * n[2])
        const len = Math.hypot(...wn) || 1
        return { p: [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]), n: wn.map((v) => v / len), t: [t[0], t[1]] }
      }
      for (let k = 0; k < index.length; k += 3) {
        const v = [index[k], index[k + 1], index[k + 2]].map(vertex)
        tris.push({ v: flip ? [v[0], v[2], v[1]] : v, mat: prim.getMaterial(), node: node.getName(), mesh: meshIndex })
      }
    }
    meshIndex++
  }
  return tris
}

/** 轉成公尺：yaw 為繞 y 軸的 90 度倍數，長邊縮放到 length，底面貼地、水平置中 */
function normalize(tris, { yaw = 0, length, axis = 2 }) {
  const turn = ([x, y, z]) => [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][yaw]
  const pts = tris.flatMap((t) => t.v.map((v) => turn(v.p)))
  const lo = [0, 1, 2].map((a) => pts.reduce((m, p) => Math.min(m, p[a]), Infinity))
  const hi = [0, 1, 2].map((a) => pts.reduce((m, p) => Math.max(m, p[a]), -Infinity))
  const s = length / (hi[axis] - lo[axis])
  const c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
  return tris.map((t) => ({ ...t, v: t.v.map((v) => ({ ...v, p: turn(v.p).map((x, a) => (x - c[a]) * s), n: turn(v.n) })) }))
}

/** 各材質放進同一張圖集；回傳把 UV 換成圖集座標的函式與圖片 */
async function buildAtlas(materials, cells, solid) {
  const size = CELL * cells
  const color = [], orm = [], slots = new Map()
  let at = 0
  const sorted = [...materials].sort((a, b) => (b.getBaseColorTexture() ? 1 : 0) - (a.getBaseColorTexture() ? 1 : 0))
  for (const m of sorted) {
    const x = (at % cells) * CELL, y = Math.floor(at / cells) * CELL
    at++
    if (at > cells * cells) throw new Error('atlas full')
    const over = solid?.(m)
    const f = over?.color ?? m.getBaseColorFactor().slice(0, 3).map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
    const [r, g, b] = f.map((v) => Math.round(v * 255))
    const tex = over ? null : m.getBaseColorTexture()
    color.push({ input: tex ? await sharp(Buffer.from(tex.getImage())).removeAlpha().resize(CELL, CELL).png().toBuffer() : await sharp({ create: { width: CELL, height: CELL, channels: 3, background: { r, g, b } } }).png().toBuffer(), left: x, top: y })
    const rough = over?.rough ?? m.getRoughnessFactor(), metal = over?.metal ?? m.getMetallicFactor()
    const mr = over ? null : m.getMetallicRoughnessTexture()
    orm.push({ input: mr ? await sharp(Buffer.from(mr.getImage())).removeAlpha().resize(CELL, CELL).png().toBuffer() : await sharp({ create: { width: CELL, height: CELL, channels: 3, background: { r: 255, g: Math.round(Math.max(0.04, rough) * 255), b: Math.round(Math.min(metal, 0.9) * 255) } } }).png().toBuffer(), left: x, top: y })
    slots.set(m, { x, y, textured: !!tex })
  }
  const image = (layers, quality) => sharp({ create: { width: size, height: size, channels: 3, background: '#808080' } }).composite(layers).webp({ quality }).toBuffer()
  const uv = (m, tri) => {
    const s = slots.get(m)
    if (!s.textured) return tri.map(() => [(s.x + CELL / 2) / size, (s.y + CELL / 2) / size])
    const shift = [0, 1].map((a) => Math.floor(Math.min(...tri.map((t) => t[a])) + 1e-3))
    return tri.map((t) => [0, 1].map((a) => ((a ? s.y : s.x) + 1.5 + Math.min(1, Math.max(0, t[a] - shift[a])) * (CELL - 3)) / size))
  }
  return { color: await image(color, 82), orm: await image(orm, 75), uv }
}

function toArrays(tris) {
  const seen = new Map(), P = [], N = [], T = [], I = []
  for (const t of tris) for (const v of t.v) {
    const key = [...v.p, ...v.n, ...v.t].map((x) => Math.round(x * 2000)).join()
    let i = seen.get(key)
    if (i === undefined) { i = P.length / 3; seen.set(key, i); P.push(...v.p); N.push(...v.n); T.push(...v.t) }
    I.push(i)
  }
  return { P: new Float32Array(P), N: new Float32Array(N), T: new Float32Array(T), I: new Uint32Array(I) }
}

function simplify(a, target) {
  if (a.I.length / 3 <= target) return a
  const attrs = new Float32Array((a.P.length / 3) * 5)
  for (let i = 0; i < a.P.length / 3; i++) attrs.set([a.N[i * 3], a.N[i * 3 + 1], a.N[i * 3 + 2], a.T[i * 2], a.T[i * 2 + 1]], i * 5)
  let [I] = MeshoptSimplifier.simplifyWithAttributes(a.I, a.P, 3, attrs, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, target * 3, 0.05, ['LockBorder'].slice(1))
  if (I.length / 3 > target * 1.25) [I] = MeshoptSimplifier.simplifySloppy(a.I, a.P, 3, null, target * 3, 0.02)
  return { ...a, I }
}

/** parts：名稱 → 三角形；每個部位一個 mesh，材質 paint 由遊戲上色 */
async function write(name, parts, atlas) {
  const doc = new Document()
  const buffer = doc.createBuffer(), scene = doc.createScene()
  let texture = null, orm = null
  if (atlas) {
    doc.createExtension(EXTTextureWebP).setRequired(true)
    texture = doc.createTexture('color').setImage(atlas.color).setMimeType('image/webp')
    orm = doc.createTexture('orm').setImage(atlas.orm).setMimeType('image/webp')
  }
  const counts = []
  for (const [part, { tris, target, material }] of Object.entries(parts)) {
    const a = simplify(toArrays(tris), target)
    const mat = doc.createMaterial(part).setRoughnessFactor(material?.rough ?? 1).setMetallicFactor(material?.metal ?? 1)
    if (!material) mat.setBaseColorTexture(texture).setMetallicRoughnessTexture(orm)
    const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', a.I)).setAttribute('POSITION', acc('VEC3', a.P)).setAttribute('NORMAL', acc('VEC3', a.N)).setMaterial(mat)
    if (!material) prim.setAttribute('TEXCOORD_0', acc('VEC2', a.T))
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(prim)))
    counts.push(`${part} ${a.I.length / 3}`)
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  const bytes = await io.writeBinary(doc)
  await (await import('node:fs/promises')).writeFile(path.join(OUT, `${name}.glb`), bytes)
  const b = getBounds(scene)
  console.log(name, `${Math.round(bytes.length / 1024)} KB`, counts.join(', '), 'size', b.max.map((v, k) => (v - b.min[k]).toFixed(2)).join('×'))
}

const remap = (tris, atlas) => tris.map((t) => { const uv = atlas.uv(t.mat, t.v.map((v) => v.t)); return { ...t, v: t.v.map((v, k) => ({ ...v, t: uv[k] })) } })
const PAINT = { rough: 0.32, metal: 0.15 }
const DARK_GLASS = { color: [0.05, 0.06, 0.07], rough: 0.06, metal: 0.4 }

/** 車窗做成不透明的深色玻璃，車內的面就不用畫 */
async function car(name, file, length, yaw, { isPaint, skip, restTarget = 3000 }) {
  const all = normalize(await readTriangles(file), { yaw, length }).filter((t) => !skip(t))
  const rest = all.filter((t) => !isPaint(t))
  const atlas = await buildAtlas(new Set(rest.map((t) => t.mat)), 3, (m) => (/glass/i.test(m.getName()) ? DARK_GLASS : null))
  await write(name, { paint: { tris: all.filter(isPaint), target: 2600, material: PAINT }, rest: { tris: remap(rest, atlas), target: restTarget } }, atlas)
}

async function brightTexels(file, materialName) {
  const doc = await io.read(path.join(SRC, 'glb', `${file}.glb`))
  const m = doc.getRoot().listMaterials().find((x) => x.getName() === materialName)
  const { data, info } = await sharp(Buffer.from(m.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return (u, v) => { const i = (Math.min(info.height - 1, Math.floor((((v % 1) + 1) % 1) * info.height)) * info.width + Math.min(info.width - 1, Math.floor((((u % 1) + 1) % 1) * info.width))) * 3; return [data[i], data[i + 1], data[i + 2]] }
}

const nameIs = (...names) => (t) => names.includes(t.mat.getName())
await car('car-sedan', '7fd6e157', 4.5, 1, { isPaint: nameIs('solar_body'), skip: (t) => /interior/i.test(t.node) || t.mat.getName() === 'solar_void' })
await car('car-suv', '2866efdf', 4.35, 1, { isPaint: nameIs('dust_body'), skip: (t) => /interior/i.test(t.node) || t.mat.getName() === 'dust_void', restTarget: 5200 })
{
  const texel = await brightTexels('055ff8a2', 'MODERNHATCH_body')
  const white = (t) => { const [r, g, b] = texel((t.v[0].t[0] + t.v[1].t[0] + t.v[2].t[0]) / 3, (t.v[0].t[1] + t.v[1].t[1] + t.v[2].t[1]) / 3); return Math.min(r, g, b) > 185 && Math.max(r, g, b) - Math.min(r, g, b) < 22 }
  await car('car-hatch', '055ff8a2', 4.0, 1, { isPaint: (t) => t.mat.getName() === 'MODERNHATCH_body' && !/wheel/i.test(t.node) && white(t), skip: nameIs('MODERNHATCH_INTERIOR') })
}
{
  // 機車的部位編號依原始檔的 mesh 順序
  const tris = normalize(await readTriangles('5d2938a1'), { yaw: 3, length: 1.82 })
  const PAINTED = new Set([12, 14, 15, 58, 65]), METAL = new Set([24, 35, 38, 61, 47, 49]), RED = new Set([30]), SILVER = new Set([8, 9, 44, 45, 48, 50, 56, 57, 51, 52, 53, 55, 54])
  const kinds = { black: { color: [0.07, 0.07, 0.075], rough: 0.7, metal: 0 }, metal: { color: [0.55, 0.56, 0.58], rough: 0.35, metal: 0.8 }, red: { color: [0.6, 0.04, 0.04], rough: 0.2, metal: 0 }, silver: { color: [0.42, 0.43, 0.45], rough: 0.45, metal: 0.6 } }
  const doc = new Document()
  const mats = Object.fromEntries(Object.keys(kinds).map((k) => [k, doc.createMaterial(k)]))
  const rest = tris.filter((t) => !PAINTED.has(t.mesh)).map((t) => ({ ...t, mat: mats[METAL.has(t.mesh) ? 'metal' : RED.has(t.mesh) ? 'red' : SILVER.has(t.mesh) ? 'silver' : 'black'] }))
  const atlas = await buildAtlas(new Set(Object.values(mats)), 2, (m) => kinds[m.getName()])
  await write('scooter', { paint: { tris: tris.filter((t) => PAINTED.has(t.mesh)), target: 1200, material: PAINT }, rest: { tris: remap(rest, atlas), target: 1500 } }, atlas)
}
{
  const tris = normalize(await readTriangles('ace3a12e'), { yaw: 0, length: 2.9, axis: 0 })
  const atlas = await buildAtlas(new Set(tris.map((t) => t.mat)), 3)
  await write('food-cart', { rest: { tris: remap(tris, atlas), target: 2200 } }, atlas)
}
{
  const tris = normalize(await readTriangles('383a234d'), { yaw: 0, length: 1.3, axis: 0 })
  const atlas = await buildAtlas(new Set(tris.map((t) => t.mat)), 1)
  await write('electric-box', { rest: { tris: remap(tris, atlas), target: 420 } }, atlas)
}
{
  // 腳踏車：車架（綠色材質）由遊戲上色；曲柄與踏板獨立成 crank，隨踩踏轉動
  const tris = normalize(await readTriangles('f033545b'), { yaw: 3, length: 1.7 })
  const green = (t) => { const [r, g, b] = t.mat.getBaseColorFactor(); return g > r * 1.5 && g > b * 1.2 }
  const atlas = await buildAtlas(new Set(tris.map((t) => t.mat)), 6)
  await write('bicycle', { paint: { tris: tris.filter(green), target: 1200, material: { rough: 0.3, metal: 0.4 } }, rest: { tris: remap(tris.filter((t) => !green(t)), atlas), target: 2600 } }, atlas)
}
{
  // 安全帽：去掉繫帶，整頂由遊戲上色
  const raw = await readTriangles('66018383')
  const ys = raw.flatMap((t) => t.v.map((v) => v.p[1])), top = Math.max(...ys), span = top - Math.min(...ys)
  const tris = normalize(raw.filter((t) => t.v.every((v) => v.p[1] > top - span * 0.62)), { yaw: 0, length: 0.29 })
  await write('helmet', { paint: { tris, target: 420, material: PAINT } })
}
{
  // 冷氣室外機：原始檔有八台，取最左邊的壁掛式
  const tris = await readTriangles('65417369')
  const parent = tris.map((_, k) => k), find = (k) => (parent[k] === k ? k : (parent[k] = find(parent[k]))), box = (t) => [0, 1, 2].map((a) => [Math.min(...t.v.map((v) => v.p[a])), Math.max(...t.v.map((v) => v.p[a]))])
  const boxes = tris.map(box)
  for (let i = 0; i < tris.length; i++) for (let j = 0; j < i; j++) if (boxes[i].every(([lo, hi], a) => lo <= boxes[j][a][1] + 0.5 && boxes[j][a][0] <= hi + 0.5)) parent[find(i)] = find(j)
  const units = new Map()
  tris.forEach((t, k) => units.set(find(k), [...(units.get(find(k)) ?? []), t]))
  const list = [...units.values()].map((u) => { const b = [0, 1, 2].map((a) => { const v = u.flatMap((t) => t.v.map((x) => x.p[a])); return [Math.min(...v), Math.max(...v)] }); return { u, b } })
  console.log('冷氣', list.map(({ u, b }) => `${u.length}:${b.map(([l, h]) => Math.round(h - l)).join('×')}@y${Math.round(b[1][0])}`).join(' '))
  const wall = list.filter((x) => x.u.length > 30 && x.u.length < 90).sort((a, b) => b.b[1][0] - a.b[1][0])[0]
  await write('air-conditioner', { rest: { tris: normalize(wall.u, { yaw: 0, length: 0.82, axis: 0 }), target: 90, material: { rough: 0.6, metal: 0.1 } } })
}

/** 讀 bake.mjs 產生的 glb：node 名稱 → 頂點陣列 */
async function rawMeshes(file) {
  const doc = await io.read(path.join(SRC, 'out', file))
  return new Map(doc.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => {
    const p = n.getMesh().listPrimitives()[0]
    return [n.getName(), { P: p.getAttribute('POSITION').getArray(), N: p.getAttribute('NORMAL').getArray(), T: p.getAttribute('TEXCOORD_0').getArray(), I: Uint32Array.from(p.getIndices().getArray()) }]
  }))
}

/** 直接寫頂點陣列；材質與貼圖由遊戲指定 */
async function writeRaw(name, meshes) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene()
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  for (const [part, a] of meshes) {
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', a.I)).setAttribute('POSITION', acc('VEC3', a.P)).setAttribute('NORMAL', acc('VEC3', a.N)).setAttribute('TEXCOORD_0', acc('VEC2', a.T))
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(prim)))
  }
  await doc.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }))
  const bytes = await io.writeBinary(doc)
  await (await import('node:fs/promises')).writeFile(path.join(OUT, `${name}.glb`), bytes)
  console.log(name, `${Math.round(bytes.length / 1024)} KB`, [...meshes].slice(0, 3).map(([n, a]) => `${n} ${a.I.length / 3}`).join(', '))
}
const welded = (a) => { const tris = []; for (let k = 0; k < a.I.length; k += 3) tris.push({ v: [0, 1, 2].map((c) => { const i = a.I[k + c]; return { p: [...a.P.slice(i * 3, i * 3 + 3)], n: [...a.N.slice(i * 3, i * 3 + 3)], t: [...a.T.slice(i * 2, i * 2 + 2)] } }) }); return toArrays(tris) }

{
  const rider = await rawMeshes('rider-raw.glb'), out = new Map([['torso', simplify(welded(rider.get('torso')), 2400)]])
  // 24 格的頂點順序相同，減面結果共用，切換時輪廓才不會跳
  const legs = [...rider].filter(([n]) => n.startsWith('legs')), { I } = simplify(legs[0][1], 760)
  const used = [...new Set(I)], to = new Map(used.map((v, k) => [v, k])), index = I.map((v) => to.get(v))
  const take = (a, n) => { const o = new Float32Array(used.length * n); used.forEach((v, k) => o.set(a.subarray(v * n, v * n + n), k * n)); return o }
  for (const [n, a] of legs) out.set(n, { P: take(a.P, 3), N: take(a.N, 3), T: take(a.T, 2), I: index })
  await writeRaw('rider', out)
  await writeRaw('scooter-rider', new Map([['rider', simplify(welded((await rawMeshes('scooter-rider-raw.glb')).get('rider')), 1100)]]))
  const tree = await rawMeshes('tree-raw.glb')
  await writeRaw('tree', new Map([['crown', tree.get('crown')], ['trunk', simplify(welded(tree.get('trunk')), 320)], ['branches', simplify(welded(tree.get('branches')), 420)]]))
}
{
  const file = (n) => path.join(SRC, 'out', n), to = (n) => path.join(OUT, `${n}.webp`)
  await sharp(file('rider-color.png')).resize(1024, 512).webp({ quality: 82 }).toFile(to('rider-color'))
  await sharp(file('rider-mask.png')).resize(1024, 512).webp({ quality: 80 }).toFile(to('rider-mask'))
  await sharp(file('scooter-rider-color.png')).resize(512, 256).webp({ quality: 80 }).toFile(to('scooter-rider-color'))
  // 葉片的顏色與透明度分開存；透明處補上葉色，縮小取樣時邊緣不會變黑
  const leaves = file('tree-leaves.png'), blurred = await sharp(leaves).resize(64, 64).flatten({ background: '#3f5426' }).resize(1024, 1024).png().toBuffer()
  await sharp(blurred).composite([{ input: leaves }]).removeAlpha().webp({ quality: 78 }).toFile(to('leaves-color'))
  await sharp(await sharp(leaves).extractChannel('alpha').png().toBuffer()).webp({ quality: 70 }).toFile(to('leaves-alpha'))
  await sharp(path.join(SRC, 'tree', 'textures', 'tree_small_02_diff_1k.jpg')).resize(256, 256).webp({ quality: 78 }).toFile(to('bark-color'))
}
