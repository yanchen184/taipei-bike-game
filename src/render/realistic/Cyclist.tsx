import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useRealisticKit, type CyclistProps } from './context'
import { CRANK, PHASES, cyclistMaterial } from './cyclistModel'
import { TIER_SPECS } from './quality'

/** 曲柄轉一圈前進的距離（m） */
const DEVELOPMENT = 5
/** 一幀移動超過這個距離（m）視為瞬移，不轉曲柄 */
const JUMP = 3
const TURN = Math.PI * 2
const BLOB = new THREE.PlaneGeometry(1, 2.3).rotateX(-Math.PI / 2).translate(0, 0.05, 0)

/** 腳踏車與踩踏的選手；車底中心為原點、+z 朝前，父物件決定位置與傾角 */
export function Cyclist({ color, rider }: CyclistProps) {
  const { assets, materials, cyclist, tier } = useRealisticKit()
  // 每位選手一份材質：近鏡淡出會改透明度，不能共用
  const material = useMemo(() => cyclistMaterial(assets, color, TIER_SPECS[tier]), [assets, color, tier])
  const root = useRef<THREE.Group>(null)
  const crank = useRef<THREE.Mesh>(null)
  const legs = useRef<THREE.Mesh>(null)
  const blob = useRef<THREE.Mesh>(null)
  const track = useMemo(() => ({ last: new THREE.Vector3(), angle: 0 }), [])

  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    const parent = root.current?.parent
    if (!parent) return
    const moved = parent.position.distanceTo(track.last)
    track.last.copy(parent.position)
    if (moved < JUMP) track.angle = (track.angle + (moved / DEVELOPMENT) * TURN) % TURN
    if (crank.current) crank.current.rotation.x = track.angle
    if (legs.current) legs.current.geometry = cyclist.legs[Math.round((track.angle / TURN) * PHASES) % PHASES]!
    if (blob.current) blob.current.rotation.z = -parent.rotation.z
  })

  return (
    <group ref={root}>
      <mesh geometry={cyclist.bike} material={material} receiveShadow />
      <mesh ref={crank} geometry={cyclist.crank} material={material} position={CRANK} receiveShadow />
      <group ref={rider}>
        <mesh geometry={cyclist.upper} material={material} receiveShadow />
        <mesh ref={legs} geometry={cyclist.legs[0]} material={material} receiveShadow />
      </group>
      <mesh ref={blob} geometry={BLOB} material={materials.blob} userData={{ keepOpacity: true }} />
    </group>
  )
}
