import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import type { TierSpec } from './quality'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const urls = import.meta.glob<string>('../../assets/realistic/*', { eager: true, query: '?url', import: 'default' })

function url(file: string): string {
  const found = urls[`../../assets/realistic/${file}`]
  if (!found) throw new Error(`realistic asset ${file} missing`)
  return found
}

const COLOR_MAPS = ['asphalt-color', 'paving-color', 'concrete-color', 'grass-color', 'facade-tile-color', 'facade-plaster-color', 'shops-color', 'sky', 'air-conditioner', 'leaves-color', 'bark-color', 'rider-color', 'scooter-rider-color'] as const
const NORMAL_MAPS = ['asphalt-normal', 'paving-normal', 'concrete-normal', 'grass-normal', 'facade-tile-normal', 'facade-plaster-normal'] as const
const ORM_MAPS = ['asphalt-orm', 'paving-orm', 'concrete-orm', 'grass-orm', 'facade-tile-orm', 'facade-plaster-orm', 'shops-orm'] as const
const SHAPE_MAPS = ['paint-wear', 'grille', 'leaves-alpha', 'rider-mask'] as const
const MODELS = ['car-sedan', 'car-suv', 'car-hatch', 'scooter', 'scooter-rider', 'food-cart', 'electric-box', 'bicycle', 'helmet', 'rider', 'walker', 'tree'] as const

type RequiredTexture = (typeof COLOR_MAPS)[number] | (typeof SHAPE_MAPS)[number]
type DetailTexture = (typeof NORMAL_MAPS)[number] | (typeof ORM_MAPS)[number]
export type TextureId = RequiredTexture | DetailTexture
export type ModelId = (typeof MODELS)[number]

/** 模型的一個部位；paint 由遊戲上色，名稱結尾 -far 是遠處用的低面數版本 */
export interface ModelPart {
  geometry: THREE.BufferGeometry
  material: THREE.MeshStandardMaterial
}

export interface RealisticAssets {
  /** 法線與粗糙度貼圖只有需要的畫質才下載 */
  textures: Readonly<Record<RequiredTexture, THREE.Texture> & Partial<Record<DetailTexture, THREE.Texture>>>
  models: Readonly<Record<ModelId, ReadonlyMap<string, ModelPart>>>
  environment: THREE.DataTexture
}

/** 量化後的頂點還原成公尺座標，之後可以直接當一般幾何用 */
function worldGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  const v = new THREE.Vector4()
  for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) {
    const size = attribute.itemSize
    const array = new Float32Array(attribute.count * size)
    for (let i = 0; i < attribute.count; i++) {
      v.fromBufferAttribute(attribute as THREE.BufferAttribute, i)
      array.set(v.toArray().slice(0, size), i * size)
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, size))
  }
  out.setIndex(mesh.geometry.index)
  mesh.updateWorldMatrix(true, false)
  return out.applyMatrix4(mesh.matrixWorld)
}

async function loadModel(loader: GLTFLoader, id: ModelId): Promise<ReadonlyMap<string, ModelPart>> {
  const { scene } = await loader.loadAsync(url(`${id}.glb`))
  const parts = new Map<string, ModelPart>()
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) parts.set(o.name, { geometry: worldGeometry(o), material: o.material as THREE.MeshStandardMaterial })
  })
  return parts
}

async function loadTexture(loader: THREE.TextureLoader, id: TextureId, color: boolean): Promise<THREE.Texture> {
  const texture = await loader.loadAsync(url(`${id}.webp`))
  texture.name = `realistic-${id}`
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

type TextureEntries = readonly (readonly [TextureId, THREE.Texture])[]

const loader = new THREE.TextureLoader()
const loadMaps = (ids: readonly TextureId[], color: boolean): Promise<TextureEntries> => Promise.all(ids.map(async (id) => [id, await loadTexture(loader, id, color)] as const))

/** 重複呼叫回傳同一個 Promise，失敗後可再試 */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null
  return () => {
    loading ??= load().catch((e: unknown) => {
      loading = null
      throw e
    })
    return loading
  }
}

const loadBase = once(async () => {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [color, shapes, models, environment] = await Promise.all([
    loadMaps(COLOR_MAPS, true),
    loadMaps(SHAPE_MAPS, false),
    Promise.all(MODELS.map(async (id) => [id, await loadModel(gltf, id)] as const)),
    new HDRLoader().loadAsync(url('env.hdr')),
  ])
  environment.mapping = THREE.EquirectangularReflectionMapping
  return { textures: [...color, ...shapes], models: Object.fromEntries(models) as RealisticAssets['models'], environment }
})
const loadOrm = once(() => loadMaps(ORM_MAPS, false))
const loadNormals = once(() => loadMaps(NORMAL_MAPS, false))

/** 下載這一級畫質需要的素材 */
export async function loadRealisticAssets(spec: TierSpec): Promise<RealisticAssets> {
  const [base, orm, normals] = await Promise.all([loadBase(), spec.pbr ? loadOrm() : [], spec.normals ? loadNormals() : []])
  return { ...base, textures: Object.fromEntries([...base.textures, ...orm, ...normals]) as RealisticAssets['textures'] }
}
