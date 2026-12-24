import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useEngine } from '../../game/EngineContext'
import type { CityMap } from '../../sim/types'
import { useRealisticKit, type RealisticKit } from './context'
import { buildProps, type PropField } from './props'
import { TIER_SPECS } from './quality'

function surfaceMesh(geometry: THREE.BufferGeometry, material: THREE.Material, castShadow: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = material.name
  mesh.castShadow = castShadow
  mesh.receiveShadow = true
  return mesh
}

function buildStreet(city: CityMap, kit: RealisticKit): { group: THREE.Group; props: PropField } {
  const { materials: m, street } = kit
  const { ground, chunks } = street
  const { details } = TIER_SPECS[kit.tier]
  const props = buildProps(city, kit)
  const group = new THREE.Group()
  group.name = 'realistic-street'
  group.add(
    surfaceMesh(ground.asphalt, m.asphalt, false),
    surfaceMesh(ground.paving, m.paving, false),
    surfaceMesh(ground.grass, m.grass, false),
    surfaceMesh(ground.curb, m.concrete, false),
    surfaceMesh(ground.viaduct, m.concrete, true),
    surfaceMesh(ground.paint, m.paint, false),
    ...chunks.flatMap((c) => [
      surfaceMesh(c.facades[0], m.facades[0], true),
      surfaceMesh(c.facades[1], m.facades[1], true),
      surfaceMesh(c.shops, m.shops, true),
      surfaceMesh(c.concrete, m.concrete, true),
      surfaceMesh(c.signs, m.signs, true),
      ...(details ? [surfaceMesh(c.grilles, m.grille, false), surfaceMesh(c.grilleFrames, m.concrete, false), surfaceMesh(c.airConditioners, m.airConditioner, true)] : []),
    ]),
    ...props.meshes,
  )
  // 都不會動，不用每幀重算矩陣
  group.traverse((o) => {
    o.matrixAutoUpdate = false
  })
  return { group, props }
}

/** 整座城市的地面、建築與街道物件；都不會動，載入時一次合成 */
export function Street() {
  const engine = useEngine()
  const { city } = engine
  const kit = useRealisticKit()
  const { group, props } = useMemo(() => buildStreet(city, kit), [city, kit])
  useFrame(() => props.update(engine.state.player.pos))
  useEffect(() => () => props.meshes.forEach((mesh) => mesh.dispose()), [props])
  return <primitive object={group} />
}
