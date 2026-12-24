import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Sign } from '../../sim/types'
import { pairFaces } from '../boxFaces'
import { plateTexture, registerSign } from '../materials'

/** 每個字的牌面寬度（m） */
const CHAR_WIDTH = 0.42
const PLATE_PAD = 0.3
const PLATE_HEIGHT = 0.6
const PLATE_DEPTH = 0.06
const POLE_HEIGHT = 3.4
const POLE_RADIUS = 0.06
const PLAQUE_CHAR = 0.9
const PLAQUE_HEIGHT = 1.2
const PLAQUE_BOTTOM = 0.4

const STREET_COLORS = { bg: '#1f6b4a', fg: '#ffffff' } as const
const PLAQUE_COLORS = { bg: '#f4efe2', fg: '#5a3b1c' } as const

const pole = new THREE.MeshLambertMaterial({ color: '#7d8a8f' })
const edge = new THREE.MeshLambertMaterial({ color: '#d8dcd9' })
const plateMaterials = new Map<string, THREE.Material[]>()

/** 牌面兩面都貼字的材質組；BoxGeometry 的材質順序是 +x −x +y −y +z −z */
export function plateFaces(text: string, colors: { bg: string; fg: string }): THREE.Material[] {
  const key = `${text}-${colors.bg}`
  const cached = plateMaterials.get(key)
  if (cached) return cached
  const map = plateTexture(text, colors.bg, colors.fg)
  const face = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0 })
  registerSign(face)
  const materials = [edge, edge, edge, edge, face, face]
  plateMaterials.set(key, materials)
  return materials
}

export function plateWidth(text: string, char = CHAR_WIDTH): number {
  return [...text].length * char + PLATE_PAD
}

interface PlateProps {
  size: readonly [width: number, height: number, depth: number]
  position: readonly [number, number, number]
  turn?: number
  material: THREE.Material[]
}

function Plate({ size: [width, height, depth], position, turn = 0, material }: PlateProps) {
  const geometry = useMemo(() => pairFaces(new THREE.BoxGeometry(width, height, depth)), [width, height, depth])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} position={position} rotation={[0, turn, 0]} material={material} />
}

/** 路口的路名牌：一根桿子，上面一塊東西向路名、下面一塊南北向路名，各自跟所指的路平行 */
function StreetSign({ sign }: { sign: Sign }) {
  const [ew, ns] = sign.lines as [string, string]
  return (
    <group position={[sign.pos.x, 0, sign.pos.z]}>
      <mesh position={[0, POLE_HEIGHT / 2, 0]} material={pole}>
        <cylinderGeometry args={[POLE_RADIUS, POLE_RADIUS, POLE_HEIGHT, 8]} />
      </mesh>
      <Plate size={[plateWidth(ew), PLATE_HEIGHT, PLATE_DEPTH]} position={[0, POLE_HEIGHT - PLATE_HEIGHT / 2, 0]} material={plateFaces(ew, STREET_COLORS)} />
      <Plate size={[plateWidth(ns), PLATE_HEIGHT, PLATE_DEPTH]} position={[0, POLE_HEIGHT - PLATE_HEIGHT * 1.6, 0]} turn={Math.PI / 2} material={plateFaces(ns, STREET_COLORS)} />
    </group>
  )
}

/** 地標旁的立牌 */
function Plaque({ sign }: { sign: Sign }) {
  const name = sign.lines[0]!
  return (
    <Plate
      size={[plateWidth(name, PLAQUE_CHAR), PLAQUE_HEIGHT, PLATE_DEPTH * 2]}
      position={[sign.pos.x, PLAQUE_BOTTOM + PLAQUE_HEIGHT / 2, sign.pos.z]}
      turn={sign.heading}
      material={plateFaces(name, PLAQUE_COLORS)}
    />
  )
}

interface SignsProps {
  signs: readonly Sign[]
  /** 離鏡頭超過這個距離（m）的路名牌不畫 */
  within: number
}

export function Signs({ signs, within }: SignsProps) {
  const plates = useRef<THREE.Group>(null)
  const street = useMemo(() => signs.filter((s) => s.kind === 'street'), [signs])
  const plaques = useMemo(() => signs.filter((s) => s.kind === 'landmark'), [signs])
  useFrame(({ camera }) => {
    if (within === Infinity) return
    plates.current?.children.forEach((o) => {
      o.visible = Math.hypot(o.position.x - camera.position.x, o.position.z - camera.position.z) < within
    })
  })
  return (
    <group>
      <group ref={plates}>
        {street.map((s) => (
          <StreetSign key={s.id} sign={s} />
        ))}
      </group>
      {plaques.map((s) => (
        <Plaque key={s.id} sign={s} />
      ))}
    </group>
  )
}
