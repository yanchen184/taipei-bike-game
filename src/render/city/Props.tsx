import { useMemo } from 'react'
import * as THREE from 'three'
import type { Parked, ParkedKind, Prop } from '../../sim/types'
import { Instanced, type Placement } from '../Instanced'
import { glow } from '../materials'
import { SIDEWALK_HEIGHT } from './heights'

const LAMP_HEIGHT = 6
const LAMP_HEAD = 0.5

const trunk = new THREE.MeshLambertMaterial({ color: '#6b4a2f' })
const leaves = new THREE.MeshLambertMaterial({ color: '#3f7d3a' })
const wood = new THREE.MeshLambertMaterial({ color: '#9a6b3f' })
const slideMaterial = new THREE.MeshLambertMaterial({ color: '#e0533d' })
const streetLeaves = new THREE.MeshLambertMaterial({ color: '#6fae45', flatShading: true })
const pole = new THREE.MeshLambertMaterial({ color: '#5c6166' })

const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0)
const CROWN = new THREE.SphereGeometry(0.5, 10, 8).translate(0, 0.5, 0)
const STREET_CROWN = new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0)

function size(p: Prop): { w: number; d: number } {
  const r = p.rect
  return r ? { w: r.maxX - r.minX, d: r.maxZ - r.minZ } : { w: 0.3, d: 0.3 }
}

interface PropLayout {
  trunks: Placement[]
  crowns: Placement[]
  benches: Placement[]
  slides: Placement[]
  poles: Placement[]
  heads: Placement[]
  streetCrowns: Placement[]
}

function layoutProps(props: readonly Prop[]): PropLayout {
  const out: PropLayout = { trunks: [], crowns: [], benches: [], slides: [], poles: [], heads: [], streetCrowns: [] }
  for (const p of props) {
    const { x, z } = p.pos
    const { w, d } = size(p)
    switch (p.kind) {
      case 'tree':
        out.trunks.push({ x, y: 0, z, sx: 0.4, sy: 2.4, sz: 0.4 })
        out.crowns.push({ x, y: 1.8, z, sx: 3, sy: 3.2, sz: 3 })
        break
      case 'bench':
        out.benches.push({ x, y: 0, z, sx: w, sy: 0.5, sz: d })
        break
      case 'slide':
        out.slides.push({ x, y: 0, z, sx: w, sy: 2, sz: d })
        break
      case 'lamp':
        out.poles.push({ x, y: 0, z, sx: 0.18, sy: LAMP_HEIGHT, sz: 0.18 })
        out.heads.push({ x, y: LAMP_HEIGHT, z, sx: LAMP_HEAD, sy: 0.25, sz: LAMP_HEAD })
        break
      case 'streetTree': {
        const scale = 0.85 + ((Math.abs(Math.round(x * 7 + z * 13)) % 4) * 0.1)
        out.trunks.push({ x, y: 0, z, sx: 0.3, sy: 2.8 * scale, sz: 0.3 })
        out.streetCrowns.push({ x, y: 2.3 * scale, z, sx: 3.5 * scale, sy: 3.3 * scale, sz: 3.5 * scale, rotY: x + z })
        break
      }
    }
  }
  return out
}

export function Props({ props }: { props: readonly Prop[] }) {
  const layout = useMemo(() => layoutProps(props), [props])
  return (
    <group>
      <Instanced items={layout.trunks} material={trunk} geometry={CYLINDER} />
      <Instanced items={layout.crowns} material={leaves} geometry={CROWN} />
      <Instanced items={layout.streetCrowns} material={streetLeaves} geometry={STREET_CROWN} />
      <Instanced items={layout.benches} material={wood} />
      <Instanced items={layout.slides} material={slideMaterial} />
      <Instanced items={layout.poles} material={pole} geometry={CYLINDER} />
      <Instanced items={layout.heads} material={glow.lampHead} />
    </group>
  )
}

const paint = new THREE.MeshLambertMaterial({ color: '#ffffff' })
/** 停在路邊的車與街道物件：寬、高、長 */
const PARKED_SIZE: Record<ParkedKind, readonly [number, number, number]> = { car: [1.75, 1.35, 4.3], scooter: [0.5, 1.05, 1.65], cart: [1.7, 1.6, 1], box: [0.9, 1.2, 0.5] }
const PARKED_COLORS = ['#e9e9e6', '#3a3d42', '#a9adb1', '#a53a3a', '#3a6493', '#d8c9a0'] as const

/** 原本畫面的路邊停車：與寫實街景同一批位置，撞得到的東西都看得到 */
export function ParkedBoxes({ parked }: { parked: readonly Parked[] }) {
  const items = useMemo(
    () =>
      parked.map(({ kind, pos, heading, luck }): Placement => {
        const [sx, sy, sz] = PARKED_SIZE[kind]
        return { x: pos.x, y: SIDEWALK_HEIGHT, z: pos.z, sx, sy, sz, rotY: heading, color: PARKED_COLORS[Math.floor(luck * 331) % PARKED_COLORS.length]! }
      }),
    [parked],
  )
  return <Instanced items={items} material={paint} />
}
