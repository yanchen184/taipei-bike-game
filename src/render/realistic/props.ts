import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { OUTWARD } from '../../sim/parked'
import type { CityMap, Parked, Side, Vec2 } from '../../sim/types'
import { SIDEWALK_HEIGHT } from '../city/heights'
import { glow } from '../materials'
import type { RealisticKit } from './context'
import { TIER_SPECS, type TierSpec } from './quality'
import { CAR_MODELS } from './vehicles'

export const CAR_COLORS = ['#e9e9e6', '#24262a', '#a9adb1', '#7d1a1c', '#23446e', '#e9e9e6', '#5a5f63'] as const
export const SCOOTER_COLORS = ['#b52a2a', '#e8e8e4', '#23262b', '#2f6ea8', '#7f8a90', '#d8c9a0'] as const
export const TAXI_YELLOW = '#f2b705'

const LAMP = { height: 6.2, arm: 1.6 } as const
const TREE_SCALE = 0.68
/** 有店面的一側每兩棵行道樹種一棵，招牌才看得到 */
const TREE_SPACING = 20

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

  constructor(kinds: ReadonlyMap<string, Kind>, { near, far }: Pick<TierSpec, 'near' | 'far'>) {
    this.fields = [...kinds].map(([name, kind]) => ({
      items: kind.items.map(({ matrix, color }) => ({ matrix, color: new THREE.Color(color ?? '#ffffff'), x: matrix.elements[12]!, z: matrix.elements[14]! })),
      levels:
        kind.far === kind.geometry
          ? [createLevel(name, kind.geometry, kind, 0, far)]
          : [createLevel(name, kind.geometry, kind, 0, near), createLevel(`${name}-far`, kind.far, kind, near, far)],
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

function addCityProps(out: Collection, city: CityMap, { assets, materials }: RealisticKit): void {
  const lamp = lampGeometry()
  const bench = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const slide = slideGeometry()
  const [crown, trunk, branches] = (['crown', 'trunk', 'branches'] as const).map((name) => assets.models.tree.get(name)!.geometry) as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const leaves = puffy(crown)
  const wood = mergeGeometries([trunk, branches])
  const shopfronts = new Set(city.buildings.map((b) => `${b.id.slice(1).split('-').slice(0, 2).join('-')}-${b.facing}`))
  for (const p of city.props) {
    const block = city.blocks.find(({ rect: r }) => p.pos.x > r.minX - 3 && p.pos.x < r.maxX + 3 && p.pos.z > r.minZ - 3 && p.pos.z < r.maxZ + 3)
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
      out.add('lamp-post', lamp.post, materials.lamp, { matrix })
      out.add('lamp-head', lamp.head, glow.lampHead, { matrix })
    } else if (p.rect) {
      const { minX, minZ, maxX, maxZ } = p.rect
      const isSlide = p.kind === 'slide'
      out.add(p.kind, isSlide ? slide : bench, isSlide ? materials.slide : materials.bench, { matrix: place(p.pos, SIDEWALK_HEIGHT, 0, 0, [maxX - minX, isSlide ? 2.4 : 0.5, maxZ - minZ]) })
    }
  }
}

/** 腳下的柔邊陰影：只有不畫即時陰影的畫質才放 */
const CAR_BLOB = new THREE.PlaneGeometry(5.2, 2.6).rotateX(-Math.PI / 2).translate(0, 0.02, 0).rotateY(Math.PI / 2)
const SCOOTER_BLOB = new THREE.PlaneGeometry(1.1, 2.2).rotateX(-Math.PI / 2).translate(0, 0.02, 0)

/** 路邊停放的汽車、機車、攤販車與變電箱；位置與碰撞範圍由 sim/parked.ts 決定 */
function addParked(out: Collection, { kind, pos, heading, luck }: Parked, { assets: { models }, vehicles, materials, tier }: RealisticKit): void {
  const blobs = TIER_SPECS[tier].shadow === 0
  if (kind === 'car') {
    const { near, far, material } = vehicles[CAR_MODELS[Math.floor(luck * 97) % CAR_MODELS.length]!]
    const color = luck > 0.85 ? TAXI_YELLOW : CAR_COLORS[Math.floor(luck * 613) % CAR_COLORS.length]!
    const matrix = place(pos, SIDEWALK_HEIGHT, heading + (luck - 0.5) * 0.06)
    out.add(CAR_MODELS[Math.floor(luck * 97) % CAR_MODELS.length]!, near, material, { matrix, color }, far)
    if (blobs) out.add('car-blob', CAR_BLOB, materials.blob, { matrix })
  } else if (kind === 'scooter') {
    const { near, far, material } = vehicles.scooter
    const matrix = place(pos, SIDEWALK_HEIGHT, heading + (luck - 0.5) * 0.2, 0.09)
    out.add('scooter', near, material, { matrix, color: SCOOTER_COLORS[Math.floor(luck * 331) % SCOOTER_COLORS.length]! }, far)
    if (blobs) out.add('scooter-blob', SCOOTER_BLOB, materials.blob, { matrix: place(pos, SIDEWALK_HEIGHT, heading) })
  } else {
    const [id, material] = kind === 'cart' ? (['food-cart', materials.foodCart] as const) : (['electric-box', materials.electricBox] as const)
    out.add(id, models[id].get('rest')!.geometry, material, { matrix: place(pos, SIDEWALK_HEIGHT, heading) })
  }
}

export function buildProps(city: CityMap, kit: RealisticKit): PropField {
  const out = new Collection()
  addCityProps(out, city, kit)
  city.parked.forEach((p) => addParked(out, p, kit))
  return new PropField(out.kinds, TIER_SPECS[kit.tier])
}
