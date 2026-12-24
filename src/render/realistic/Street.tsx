import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useEngine } from '../../game/EngineContext'
import type { Building, CityMap } from '../../sim/types'
import { buildBuildings, buildDistantSigns } from './buildings'
import { useTrialKit, type Trial } from './context'
import { buildGround } from './ground'
import { buildProps, type PropField } from './props'

function surfaceMesh(geometry: THREE.BufferGeometry, material: THREE.Material, castShadow: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = material.name
  mesh.castShadow = castShadow
  mesh.receiveShadow = true
  return mesh
}

function buildStreet(city: CityMap, trial: Trial): { group: THREE.Group; props: PropField } {
  const m = trial.materials
  const ground = buildGround(city, trial.zone)
  const inside = (b: Building) => trial.zone.contains({ x: b.footprint.minX, z: b.footprint.minZ })
  const houses = buildBuildings(city.buildings.filter(inside), trial.atlas)
  const distantSigns = buildDistantSigns(city.buildings.filter((b) => !inside(b)), trial.atlas)
  const props = buildProps(city, trial)
  const group = new THREE.Group()
  group.name = 'realistic-street'
  group.add(
    surfaceMesh(ground.asphalt, m.asphalt, false),
    surfaceMesh(ground.paving, m.paving, false),
    surfaceMesh(ground.grass, m.grass, false),
    surfaceMesh(ground.curb, m.concrete, false),
    surfaceMesh(ground.paint, m.paint, false),
    surfaceMesh(houses.facades[0], m.facades[0], true),
    surfaceMesh(houses.facades[1], m.facades[1], true),
    surfaceMesh(houses.shops, m.shops, true),
    surfaceMesh(houses.concrete, m.concrete, true),
    surfaceMesh(houses.grilles, m.grille, false),
    surfaceMesh(houses.airConditioners, m.airConditioner, true),
    surfaceMesh(houses.signs, m.signs, true),
    surfaceMesh(distantSigns, m.signs, false),
    ...props.meshes,
  )
  return { group, props }
}

/** 試做路段的地面、建築與街景物件；都不會動，載入時一次合成 */
export function Street() {
  const engine = useEngine()
  const { city } = engine
  const trial = useTrialKit()
  const { group, props } = useMemo(() => buildStreet(city, trial), [city, trial])
  useFrame(() => props.update(engine.state.player.pos))
  useEffect(
    () => () =>
      group.children.forEach((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
        else if (o instanceof THREE.Mesh) o.geometry.dispose()
      }),
    [group],
  )
  return <primitive object={group} />
}
