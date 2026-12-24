import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useEngine } from '../../game/EngineContext'
import { writeVehiclePose } from '../../sim/traffic'
import { useRealisticKit, type RealisticKit } from './context'
import { fitMaterial } from './materials'
import { CAR_COLORS, SCOOTER_COLORS, TAXI_YELLOW } from './props'
import { TIER_SPECS } from './quality'
import { CAR_MODELS, type VehicleId } from './vehicles'

const BLOB_Y = 0.05
const BLOB = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, BLOB_Y, 0)

interface Layer {
  mesh: THREE.InstancedMesh
  /** 這個部位要套用每台車的顏色 */
  painted: boolean
}

interface Fleet {
  /** 在全部車輛中的索引 */
  indices: number[]
  colors: THREE.Color[]
  near: Layer[]
  far: Layer[]
}

function layer(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, painted: boolean): Layer {
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.name = 'realistic-traffic-part'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.count = 0
  if (painted) mesh.setColorAt(0, new THREE.Color())
  return { mesh, painted }
}

function createFleet({ vehicles, assets, materials }: RealisticKit, id: VehicleId, indices: number[], palette: readonly string[]): Fleet {
  const count = indices.length
  const model = vehicles[id]
  const shadow = BLOB.clone().scale(id === 'scooter' ? 1.1 : 2.6, 1, id === 'scooter' ? 2.4 : 5.4)
  const near = [layer(model.near, model.material, count, true), layer(shadow, materials.blob, count, false)]
  const far = [layer(model.far, model.material, count, true)]
  if (id === 'scooter') {
    const rider = assets.models['scooter-rider'].get('rider')!.geometry
    const helmet = assets.models.helmet.get('paint')!
    const cap = helmet.geometry.clone().translate(0, 1.64, -0.17)
    near.push(layer(rider, materials.scooterRider, count, false), layer(cap, helmet.material, count, true))
    far.push(layer(rider, materials.scooterRider, count, false))
  }
  return { indices, near, far, colors: indices.map((i) => new THREE.Color(palette[i % palette.length])) }
}

function put(layers: readonly Layer[], slot: number, m: THREE.Matrix4, color: THREE.Color): void {
  for (const { mesh, painted } of layers) {
    mesh.setMatrixAt(slot, m)
    if (painted) mesh.setColorAt(slot, color)
  }
}

function flush(layers: readonly Layer[], count: number): void {
  for (const { mesh } of layers) {
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
}

/** 每種車型分近、遠兩組 InstancedMesh，每幀只填玩家附近的車 */
export function Traffic() {
  const engine = useEngine()
  const kit = useRealisticKit()
  const vehicles = engine.state.traffic.vehicles
  // 車輛種類與數量在一局中固定，所以只看數量
  const fleets = useMemo(() => {
    const of = (test: (i: number) => boolean) => vehicles.flatMap((_, i) => (test(i) ? [i] : []))
    const cars = CAR_MODELS.map((id, k) => createFleet(kit, id, of((i) => vehicles[i]!.kind === 'car' && i % CAR_MODELS.length === k), [...CAR_COLORS, TAXI_YELLOW]))
    return [...cars, createFleet(kit, 'scooter', of((i) => vehicles[i]!.kind === 'scooter'), SCOOTER_COLORS)]
  }, [kit, vehicles.length])
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), pose: { pos: { x: 0, z: 0 }, heading: 0 } }), [])

  useEffect(() => () => fleets.forEach((f) => [...f.near, ...f.far].forEach(({ mesh }) => mesh.dispose())), [fleets])

  const { near: detailed, far: visible } = TIER_SPECS[kit.tier]
  useFrame(() => {
    const { m, pose } = scratch
    const all = engine.state.traffic.vehicles
    const p = engine.state.player.pos
    for (const { indices, near, far, colors } of fleets) {
      let [close, distant] = [0, 0]
      indices.forEach((i, k) => {
        writeVehiclePose(engine.routes, all[i]!, pose)
        const d = Math.hypot(pose.pos.x - p.x, pose.pos.z - p.z)
        if (d > visible) return
        m.makeRotationY(pose.heading).setPosition(pose.pos.x, 0, pose.pos.z)
        if (d < detailed) put(near, close++, m, colors[k]!)
        else put(far, distant++, m, colors[k]!)
      })
      flush(near, close)
      flush(far, distant)
    }
  })

  return (
    <group name="realistic-traffic">
      {fleets.flatMap((f) => [...f.near, ...f.far].map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />))}
    </group>
  )
}

/** 玩家的計程車：黃色轎車加車頂燈 */
export function Taxi() {
  const { assets, materials, tier } = useRealisticKit()
  const sedan = assets.models['car-sedan']
  const { yellow, rest } = useMemo(() => {
    const paint = sedan.get('paint')!.material.clone()
    paint.color.set(TAXI_YELLOW)
    return { yellow: fitMaterial(paint, TIER_SPECS[tier]), rest: fitMaterial(sedan.get('rest')!.material, TIER_SPECS[tier]) }
  }, [sedan, tier])
  return (
    <group>
      <mesh geometry={sedan.get('paint')!.geometry} material={yellow} receiveShadow />
      <mesh geometry={sedan.get('rest')!.geometry} material={rest} receiveShadow />
      <mesh position={[0, 1.52, -0.1]}>
        <boxGeometry args={[0.6, 0.16, 0.24]} />
        <meshStandardMaterial color="#f7f4e4" emissive="#ffe9a8" emissiveIntensity={0.3} />
      </mesh>
      <mesh geometry={BLOB} material={materials.blob} scale={[2.6, 1, 5.4]} />
    </group>
  )
}
