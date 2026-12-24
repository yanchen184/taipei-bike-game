import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CityMap, Side, Vec2 } from '../../sim/types'
import { SIDEWALK_HEIGHT } from '../city/heights'
import { glow } from '../materials'
import type { Trial } from './context'
import { CAR_MODELS, FAR_DISTANCE } from './vehicles'
import { OUTWARD, frontagePoint, type Frontage } from './zone'

export const CAR_COLORS = ['#e9e9e6', '#24262a', '#a9adb1', '#7d1a1c', '#23446e', '#e9e9e6', '#5a5f63'] as const
export const SCOOTER_COLORS = ['#b52a2a', '#e8e8e4', '#23262b', '#2f6ea8', '#7f8a90', '#d8c9a0'] as const
export const TAXI_YELLOW = '#f2b705'

/** 停在路緣上：靠騎樓那側的輪子在人行道、另一側在馬路 */
const PARKED = { along: [20, 40], out: 1.4, roll: -0.1, lift: SIDEWALK_HEIGHT / 2 } as const
/** 機車格：與行道樹、路燈錯開的位置，每排的台數 */
const SCOOTER_ROWS = [{ along: 6.3, count: 4 }, { along: 11.2, count: 4 }, { along: 46.4, count: 4 }, { along: 51.2, count: 4 }] as const
const SCOOTER_GAP = 0.78
const SCOOTER_OUT = 0.95
const CART_ALONG = 27.5
const BOX_ALONG = 36.8
const LAMP = { height: 6.2, arm: 1.6 } as const
const TREE_SCALE = 0.68
/** 有店面的一側每兩棵行道樹種一棵，招牌才看得到 */
const TREE_SPACING = 20

/** 離玩家超過這個距離（m）的物件不畫 */
const PROP_DISTANCE = 190
/** 玩家移動超過這個距離（m）才重新挑選要畫的物件 */
const REFRESH_STEP = 5

interface Item {
  matrix: THREE.Matrix4
  color?: string
}

interface Kind {
  geometry: THREE.BufferGeometry
  /** 遠處改用的低面數幾何 */
  far: THREE.BufferGeometry
  material: THREE.Material
  items: Item[]
}

/** 可重現的 0–1 亂數 */
function roll(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function place(p: Vec2, y: number, heading: number, tilt = 0, scale: readonly [number, number, number] = [1, 1, 1]): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, heading, tilt, 'YXZ'))
  return new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(...scale))
}

/** 依種類收集實例 */
class Collection {
  readonly kinds = new Map<string, Kind>()

  add(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, item: Item, far = geometry): void {
    const kind = this.kinds.get(name) ?? { geometry, far, material, items: [] }
    kind.items.push(item)
    this.kinds.set(name, kind)
  }
}

interface Level {
  mesh: THREE.InstancedMesh
  from: number
  to: number
}

function createLevel(name: string, geometry: THREE.BufferGeometry, { material, items }: Kind, from: number, to: number): Level {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length)
  mesh.name = `realistic-${name}`
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  if (items.some((item) => item.color)) mesh.setColorAt(0, new THREE.Color())
  return { mesh, from, to }
}

/** 街景物件：每種近、遠各一個 InstancedMesh，隨玩家位置重新挑選 */
export class PropField {
  readonly meshes: THREE.InstancedMesh[]
  private readonly fields: { items: { matrix: THREE.Matrix4; color: THREE.Color; x: number; z: number }[]; levels: Level[] }[]
  private at: Vec2 | null = null

  constructor(kinds: ReadonlyMap<string, Kind>) {
    this.fields = [...kinds].map(([name, kind]) => ({
      items: kind.items.map(({ matrix, color }) => ({ matrix, color: new THREE.Color(color ?? '#ffffff'), x: matrix.elements[12]!, z: matrix.elements[14]! })),
      levels:
        kind.far === kind.geometry
          ? [createLevel(name, kind.geometry, kind, 0, PROP_DISTANCE)]
          : [createLevel(name, kind.geometry, kind, 0, FAR_DISTANCE), createLevel(`${name}-far`, kind.far, kind, FAR_DISTANCE, PROP_DISTANCE)],
    }))
    this.meshes = this.fields.flatMap((f) => f.levels.map((l) => l.mesh))
  }

  update({ x, z }: Vec2): void {
    if (this.at && Math.hypot(this.at.x - x, this.at.z - z) < REFRESH_STEP) return
    this.at = { x, z }
    for (const { items, levels } of this.fields) {
      for (const { mesh, from, to } of levels) {
        let shown = 0
        for (const item of items) {
          const d = Math.hypot(item.x - x, item.z - z)
          if (d < from || d >= to) continue
          mesh.setMatrixAt(shown, item.matrix)
          if (mesh.instanceColor) mesh.setColorAt(shown, item.color)
          shown++
        }
        mesh.count = shown
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
  }
}

function lampGeometry(): { post: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const pole = new THREE.CylinderGeometry(0.06, 0.1, LAMP.height, 8).translate(0, LAMP.height / 2, 0)
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 8).translate(0, 0.25, 0)
  const arm = new THREE.CylinderGeometry(0.045, 0.055, LAMP.arm, 6).rotateX(Math.PI / 2 - 0.12).translate(0, LAMP.height + 0.07, LAMP.arm / 2)
  return {
    post: mergeGeometries([pole, base, arm]),
    head: new THREE.BoxGeometry(0.24, 0.1, 0.62).translate(0, LAMP.height + 0.16, LAMP.arm + 0.2),
  }
}

/** 單位大小的溜滑梯：平台、四根柱子、滑道 */
function slideGeometry(): THREE.BufferGeometry {
  const post = (x: number, z: number) => new THREE.BoxGeometry(0.04, 1, 0.06).translate(x, 0.5, z)
  return mergeGeometries([
    ...[-0.47, -0.12].flatMap((x) => [post(x, -0.3), post(x, 0.3)]),
    new THREE.BoxGeometry(0.4, 0.04, 0.66).translate(-0.3, 0.6, 0),
    new THREE.BoxGeometry(0.46, 0.05, 0.74).translate(-0.3, 1, 0),
    new THREE.BoxGeometry(0.85, 0.03, 0.5).rotateZ(-0.78).translate(0.18, 0.3, 0),
  ])
}

/** 樹冠的法線改成由中心朝外，整叢葉子像一團體積受光 */
function puffy(crown: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = crown.clone()
  out.computeBoundingBox()
  const center = out.boundingBox!.getCenter(new THREE.Vector3())
  const p = out.getAttribute('position')
  const v = new THREE.Vector3()
  const normals = Array.from({ length: p.count }, (_, k) => v.fromBufferAttribute(p, k).sub(center).setY(v.y + 1.6).normalize().toArray()).flat()
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return out
}

/** 路燈與行道樹離哪一邊的馬路最近 */
function sideOf(p: Vec2, rect: { minX: number; minZ: number; maxX: number; maxZ: number }): Side {
  const gaps: [Side, number][] = [['w', p.x - rect.minX], ['e', rect.maxX - p.x], ['n', p.z - rect.minZ], ['s', rect.maxZ - p.z]]
  return gaps.reduce((a, b) => (b[1] < a[1] ? b : a))[0]
}

const lampPost = new THREE.MeshStandardMaterial({ name: 'realistic-lamp', color: '#7d8486', metalness: 0.6, roughness: 0.45 })
const playground = new THREE.MeshStandardMaterial({ name: 'realistic-slide', color: '#c8452f', roughness: 0.5 })
const benchWood = new THREE.MeshStandardMaterial({ name: 'realistic-bench', color: '#7a5636', roughness: 0.8 })

function addCityProps(out: Collection, city: CityMap, { zone, assets, materials }: Trial): void {
  const lamp = lampGeometry()
  const bench = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const slide = slideGeometry()
  const [crown, trunk, branches] = (['crown', 'trunk', 'branches'] as const).map((name) => assets.models.tree.get(name)!.geometry) as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const leaves = puffy(crown)
  const wood = mergeGeometries([trunk, branches])
  const shopfronts = new Set(city.buildings.map((b) => `${b.id.slice(1).split('-').slice(0, 2).join('-')}-${b.facing}`))
  for (const p of city.props) {
    const block = zone.blocks.find(({ rect: r }) => p.pos.x > r.minX - 3 && p.pos.x < r.maxX + 3 && p.pos.z > r.minZ - 3 && p.pos.z < r.maxZ + 3)
    if (!block) continue
    const side = sideOf(p.pos, block.rect)
    const luck = roll(p.pos.x, p.pos.z)
    const along = side === 'n' || side === 's' ? p.pos.x - block.rect.minX : p.pos.z - block.rect.minZ
    if (p.kind === 'streetTree' && shopfronts.has(`${block.i}-${block.j}-${side}`) && along % TREE_SPACING > TREE_SPACING / 2) continue
    if (p.kind === 'streetTree' || p.kind === 'tree') {
      const s = (p.kind === 'tree' ? 1 : TREE_SCALE) * (0.88 + luck * 0.26)
      const matrix = place(p.pos, SIDEWALK_HEIGHT, luck * Math.PI * 2, 0, [s, s * 1.25, s])
      out.add('tree-crown', leaves, materials.crown, { matrix })
      out.add('tree-wood', wood, materials.bark, { matrix }, trunk)
    } else if (p.kind === 'lamp') {
      const matrix = place(p.pos, SIDEWALK_HEIGHT, OUTWARD[side])
      out.add('lamp-post', lamp.post, lampPost, { matrix })
      out.add('lamp-head', lamp.head, glow.lampHead, { matrix })
    } else if (p.rect) {
      const { minX, minZ, maxX, maxZ } = p.rect
      const isSlide = p.kind === 'slide'
      out.add(p.kind, isSlide ? slide : bench, isSlide ? playground : benchWood, { matrix: place(p.pos, SIDEWALK_HEIGHT, 0, 0, [maxX - minX, isSlide ? 2.4 : 0.5, maxZ - minZ]) })
    }
  }
}

/** 路邊違停汽車、整排機車、攤販與變電箱 */
function addStreetLife(out: Collection, f: Frontage, { assets: { models }, vehicles }: Trial): void {
  const outward = OUTWARD[f.side]
  const still = (id: 'food-cart' | 'electric-box', matrix: THREE.Matrix4) => {
    const { geometry, material } = models[id].get('rest')!
    out.add(id, geometry, material, { matrix })
  }
  const seed = f.block.i * 7 + f.block.j * 13 + outward
  PARKED.along.forEach((along, k) => {
    const luck = roll(seed, k)
    if (luck < 0.15) return
    const id = CAR_MODELS[Math.floor(luck * 97) % CAR_MODELS.length]!
    const color = luck > 0.85 ? TAXI_YELLOW : CAR_COLORS[Math.floor(luck * 613) % CAR_COLORS.length]!
    out.add(id, vehicles[id].near, vehicles[id].material, { matrix: place(frontagePoint(f, along, PARKED.out), PARKED.lift, outward - Math.PI / 2 + (luck - 0.5) * 0.06, PARKED.roll), color }, vehicles[id].far)
  })
  for (const row of SCOOTER_ROWS) {
    for (let k = 0; k < row.count; k++) {
      const p = frontagePoint(f, row.along + k * SCOOTER_GAP, SCOOTER_OUT)
      const luck = roll(p.x, p.z)
      if (luck < 0.12) continue
      const matrix = place(p, SIDEWALK_HEIGHT, outward + (luck - 0.5) * 0.22, 0.09)
      out.add('scooter', vehicles.scooter.near, vehicles.scooter.material, { matrix, color: SCOOTER_COLORS[Math.floor(luck * 331) % SCOOTER_COLORS.length]! }, vehicles.scooter.far)
    }
  }
  if (f.segment % 2 === 0) still('food-cart', place(frontagePoint(f, CART_ALONG, 0.85), SIDEWALK_HEIGHT, outward))
  if (f.segment % 3 !== 2) still('electric-box', place(frontagePoint(f, BOX_ALONG, 0.3), SIDEWALK_HEIGHT, outward))
}

export function buildProps(city: CityMap, trial: Trial): PropField {
  const out = new Collection()
  addCityProps(out, city, trial)
  trial.zone.frontages.forEach((f) => addStreetLife(out, f, trial))
  return new PropField(out.kinds)
}
