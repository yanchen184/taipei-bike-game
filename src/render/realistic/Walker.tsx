import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useRealisticKit } from './context'
import { WALK_PHASES, cyclistMaterial } from './cyclistModel'
import { TIER_SPECS } from './quality'

/** 走一圈（左右各一步）前進的距離（m），與 scripts/realistic/walk.html 相同 */
const STRIDE = 1.7
/** 一幀移動超過這個距離（m）視為瞬移，不擺動 */
const JUMP = 3
/** 停下超過這個時間（秒）才換成站姿，連線玩家的位置更新有間隔 */
const STOP_SECONDS = 0.15
const BLOB = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2).translate(0, 0.05, 0)

/** 下車走路的人物；腳底為原點、+z 朝前，父物件決定位置與方向 */
export function Walker({ color }: { color: string }) {
  const { assets, materials, cyclist, tier } = useRealisticKit()
  const material = useMemo(() => cyclistMaterial(assets, color, TIER_SPECS[tier]), [assets, color, tier])
  const body = useRef<THREE.Mesh>(null)
  const track = useMemo(() => ({ last: new THREE.Vector3(), distance: 0, still: 0 }), [])

  useEffect(() => () => material.dispose(), [material])

  useFrame((_, delta) => {
    const parent = body.current?.parent?.parent
    if (!body.current || !parent) return
    const moved = parent.position.distanceTo(track.last)
    track.last.copy(parent.position)
    track.still = moved > 1e-4 ? 0 : track.still + delta
    if (moved < JUMP) track.distance = (track.distance + moved) % STRIDE
    body.current.geometry = track.still > STOP_SECONDS ? cyclist.stand : cyclist.walk[Math.floor((track.distance / STRIDE) * WALK_PHASES) % WALK_PHASES]!
  })

  return (
    <group>
      <mesh ref={body} geometry={cyclist.stand} material={material} receiveShadow />
      <mesh geometry={BLOB} material={materials.blob} />
    </group>
  )
}
