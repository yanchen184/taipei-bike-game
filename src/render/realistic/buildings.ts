import * as THREE from 'three'
import { ARCADE_DEPTH, FLOOR_HEIGHT } from '../../sim/city'
import type { Building, Side } from '../../sim/types'
import { hash, signOf } from '../city/Buildings'
import { SIDEWALK_HEIGHT } from '../city/heights'
import { GeometryBuilder, type UvRect } from './builder'
import { FACADE_HEIGHT, FACADE_WIDTH, WINDOWS } from './facade'

const PILLAR = 0.6
const CONCRETE_TILE = 3
const GRILLE_DEPTH = 0.45
const BOARD_HEIGHT = 1.05
const BLADE_WIDTH = 1.1
const ROOF_SHEDS = ['#7f9aa8', '#6f8f7c', '#9a6a55'] as const

/** 建築自己的座標：u 沿立面由左到右（從馬路看），d 由立面往屋內；回傳世界 xz */
type Local = (u: number, d: number) => readonly [number, number]

function localFrame(b: Building): { at: Local; width: number; depth: number } {
  const f = b.footprint
  const [w, d] = [f.maxX - f.minX, f.maxZ - f.minZ]
  const frames: Record<Side, { at: Local; width: number; depth: number }> = {
    s: { at: (u, v) => [f.minX + u, f.maxZ - v], width: w, depth: d },
    n: { at: (u, v) => [f.maxX - u, f.minZ + v], width: w, depth: d },
    e: { at: (u, v) => [f.maxX - v, f.maxZ - u], width: d, depth: w },
    w: { at: (u, v) => [f.minX + v, f.minZ + u], width: d, depth: w },
  }
  return frames[b.facing]
}

export interface SignAtlas {
  boards: ReadonlyMap<string, UvRect>
  blades: ReadonlyMap<string, UvRect>
  texture: THREE.CanvasTexture
}

const PALETTES = [
  ['#b3131f', '#fff6e6', '#ffd34d'],
  ['#f4f1e8', '#b3131f', '#1d4f91'],
  ['#154a8a', '#ffffff', '#ffd34d'],
  ['#f0b92a', '#7a1212', '#7a1212'],
  ['#0f6b4f', '#ffffff', '#f6e27a'],
] as const
const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif'
const ATLAS = { width: 2048, height: 2560 } as const
const BOARD = { width: 1024, height: 128 } as const
const BLADE = { width: 128, height: 512 } as const

/** 所有店名的橫招與直招畫在同一張圖，整條街的招牌一次畫完 */
export function createSignAtlas(names: readonly string[]): SignAtlas {
  const el = document.createElement('canvas')
  el.width = ATLAS.width
  el.height = ATLAS.height
  const g = el.getContext('2d')!
  const boards = new Map<string, UvRect>()
  const blades = new Map<string, UvRect>()
  const plate = (x: number, y: number, w: number, h: number, [bg, , edge]: readonly [string, string, string]) => {
    g.fillStyle = bg
    g.fillRect(x, y, w, h)
    const shade = g.createLinearGradient(x, y, x, y + h)
    shade.addColorStop(0, 'rgba(255,255,255,0.16)')
    shade.addColorStop(0.5, 'rgba(255,255,255,0)')
    shade.addColorStop(1, 'rgba(0,0,0,0.28)')
    g.fillStyle = shade
    g.fillRect(x, y, w, h)
    g.strokeStyle = edge
    g.lineWidth = 5
    g.strokeRect(x + 7, y + 7, w - 14, h - 14)
    return [x / ATLAS.width, 1 - (y + h) / ATLAS.height, (x + w) / ATLAS.width, 1 - y / ATLAS.height] as const
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  names.forEach((name, k) => {
    const palette = PALETTES[k % PALETTES.length]!
    const [bx, by] = [(k % 2) * BOARD.width, Math.floor(k / 2) * BOARD.height]
    boards.set(name, plate(bx, by, BOARD.width, BOARD.height, palette))
    g.fillStyle = palette[1]
    g.font = `900 92px ${FONT}`
    // 一棟兩個店面，左右各寫一次
    for (const center of [0.26, 0.74]) [...name].forEach((c, i) => g.fillText(c, bx + BOARD.width * center + (i - (name.length - 1) / 2) * 98, by + 68, 78))
    const [vx, vy] = [(k % 16) * BLADE.width, ATLAS.height - BLADE.height * (1 + Math.floor(k / 16))]
    blades.set(name, plate(vx, vy, BLADE.width, BLADE.height, palette))
    g.fillStyle = palette[1]
    const size = Math.min(100, 440 / name.length)
    g.font = `900 ${size}px ${FONT}`
    ;[...name].forEach((c, i) => g.fillText(c, vx + BLADE.width / 2, vy + BLADE.height / 2 + (i - (name.length - 1) / 2) * (size + 6)))
  })
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return { boards, blades, texture }
}

export interface BuildingGeometry {
  facades: readonly [THREE.BufferGeometry, THREE.BufferGeometry]
  shops: THREE.BufferGeometry
  concrete: THREE.BufferGeometry
  grilles: THREE.BufferGeometry
  airConditioners: THREE.BufferGeometry
  signs: THREE.BufferGeometry
}

/** 把建築原本的粉彩底色調淡，當成磁磚與水泥的色差 */
function wallTint(color: string): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45)
}

/** 四個 6 m 店面在圖集中的位置 */
function shopUv(k: number): UvRect {
  const [col, row] = [k % 2, Math.floor(k / 2)]
  return [col / 2, row ? 0 : 0.5, (col + 1) / 2, row ? 0.5 : 1]
}

/** 從騎樓上方伸出、垂直於立面的直招 */
function addBlade(out: GeometryBuilder, b: Building, atlas: SignAtlas): void {
  const sign = signOf(b)
  if (!sign) return
  const { at, width } = localFrame(b)
  const uv = atlas.blades.get(sign.text)!
  const u = sign.corner ? width - 0.5 : 0.5
  const [y0, y1] = [FLOOR_HEIGHT + 1.1, FLOOR_HEIGHT + 1.1 + Math.min(4.4, 1.15 * sign.text.length + 0.5)]
  const [near, tip] = [-0.1, -0.1 - BLADE_WIDTH]
  out.wall(...at(u - 0.1, near), ...at(u - 0.1, tip), y0, y1, uv)
  out.wall(...at(u + 0.1, tip), ...at(u + 0.1, near), y0, y1, uv)
  out.wall(...at(u - 0.1, tip), ...at(u + 0.1, tip), y0, y1, [uv[0], uv[1], uv[0] + 0.004, uv[1] + 0.004])
}

/** 試做範圍外的建築只補直招，整座城市的招牌一次畫完 */
export function buildDistantSigns(buildings: readonly Building[], atlas: SignAtlas): THREE.BufferGeometry {
  const out = new GeometryBuilder()
  buildings.forEach((b) => addBlade(out, b, atlas))
  return out.build()
}

export function buildBuildings(buildings: readonly Building[], atlas: SignAtlas): BuildingGeometry {
  const facades = [new GeometryBuilder(), new GeometryBuilder()] as const
  const [shops, concrete, grilles, acs, signs] = Array.from({ length: 5 }, () => new GeometryBuilder()) as [GeometryBuilder, GeometryBuilder, GeometryBuilder, GeometryBuilder, GeometryBuilder]

  for (const b of buildings) {
    if (b.kind === 'tower') continue
    const h = hash(b.id)
    const { at, width, depth } = localFrame(b)
    const wall = (g: GeometryBuilder, from: readonly [number, number], to: readonly [number, number], y0: number, y1: number, uv: UvRect, color?: THREE.ColorRepresentation) =>
      g.wall(...at(...from), ...at(...to), y0, y1, uv, color)
    /** 水平面：從屋外左前角繞一圈；up 為 false 時朝下 */
    const slab = (g: GeometryBuilder, u0: number, u1: number, d0: number, d1: number, y: number, up: boolean, color?: THREE.ColorRepresentation) => {
      const p = ([u, d]: readonly [number, number]) => { const [x, z] = at(u, d); return [x, y, z] as const }
      const ring = up ? [[u0, d0], [u1, d0], [u1, d1], [u0, d1]] as const : [[u0, d1], [u1, d1], [u1, d0], [u0, d0]] as const
      g.quad([p(ring[0]), p(ring[1]), p(ring[2]), p(ring[3])], [0, 0, (u1 - u0) / CONCRETE_TILE, (d1 - d0) / CONCRETE_TILE], color)
    }
    /** 方塊的四面與頂、底；u、d 為建築座標 */
    const block = (g: GeometryBuilder, u0: number, u1: number, d0: number, d1: number, y0: number, y1: number, color?: THREE.ColorRepresentation) => {
      const uv = (w: number): UvRect => [0, 0, w / CONCRETE_TILE, (y1 - y0) / CONCRETE_TILE]
      wall(g, [u0, d0], [u1, d0], y0, y1, uv(u1 - u0), color)
      wall(g, [u1, d0], [u1, d1], y0, y1, uv(d1 - d0), color)
      wall(g, [u1, d1], [u0, d1], y0, y1, uv(u1 - u0), color)
      wall(g, [u0, d1], [u0, d0], y0, y1, uv(d1 - d0), color)
      slab(g, u0, u1, d0, d1, y1, true, color)
      slab(g, u0, u1, d0, d1, y0, false, color)
    }

    const base = b.arcade ? FLOOR_HEIGHT : 0
    const tint = wallTint(b.color)
    const facade = facades[h % 3 === 0 ? 1 : 0]
    const v0 = (h >> 3) % 2 === 0 ? 0 : 0.5
    const v1 = v0 + (b.height - base) / FACADE_HEIGHT
    const [f, s] = [width / FACADE_WIDTH, depth / FACADE_WIDTH]
    wall(facade, [0, 0], [width, 0], base, b.height, [0, v0, f, v1], tint)
    wall(facade, [width, 0], [width, depth], base, b.height, [0, v0, s, v1], tint)
    wall(facade, [width, depth], [0, depth], base, b.height, [0, v0, f, v1], tint)
    wall(facade, [0, depth], [0, 0], base, b.height, [0, v0, s, v1], tint)

    slab(concrete, 0, width, 0, depth, b.height, true, '#9d9a94')
    for (const [u0, u1, d0, d1] of [[0, width, 0, 0.18], [0, width, depth - 0.18, depth], [0, 0.18, 0, depth], [width - 0.18, width, 0, depth]] as const) block(concrete, u0, u1, d0, d1, b.height, b.height + 0.9, tint)
    if (h % 5 < 3) {
      const shed = ROOF_SHEDS[h % ROOF_SHEDS.length]!
      block(concrete, 1.2, width * 0.72, 3, depth * 0.6, b.height, b.height + 2.5, shed)
    } else block(concrete, 2, 3.6, 4, 5.6, b.height, b.height + 2.2, '#dfe3e6')

    if (b.arcade) {
      const back = ARCADE_DEPTH
      for (const [k, u] of [0, width / 2].entries()) {
        wall(shops, [u, back], [u + width / 2, back], 0, FLOOR_HEIGHT, shopUv((h + k * 3) % 4))
      }
      slab(concrete, 0, width, 0, back, FLOOR_HEIGHT, false, '#b9b6ae')
      for (const u of [0, width / 2 - PILLAR / 2, width - PILLAR]) block(concrete, u, u + PILLAR, 0, PILLAR, SIDEWALK_HEIGHT, FLOOR_HEIGHT, tint)
      wall(concrete, [0, depth], [0, back], 0, FLOOR_HEIGHT, [0, 0, 5, 1], tint)
      wall(concrete, [width, back], [width, depth], 0, FLOOR_HEIGHT, [0, 0, 5, 1], tint)
    }

    const floors = Math.round((b.height - base) / FLOOR_HEIGHT)
    for (let floor = 0; floor < floors; floor++) {
      WINDOWS.forEach((w, k) => {
        const roll = hash(`${b.id}-${floor}-${k}`)
        const y = base + floor * FLOOR_HEIGHT + w.y
        if (w.width > 1 && roll % 100 < 48) {
          const [u0, u1, y0, y1] = [w.x - 0.08, w.x + w.width + 0.08, y - 0.12, y + w.height + 0.1]
          wall(grilles, [u0, -GRILLE_DEPTH], [u1, -GRILLE_DEPTH], y0, y1, [0, 0, (u1 - u0) / 1.2, 1])
          wall(grilles, [u0, 0], [u0, -GRILLE_DEPTH], y0, y1, [0, 0, 0.36, 1])
          wall(grilles, [u1, -GRILLE_DEPTH], [u1, 0], y0, y1, [0, 0, 0.36, 1])
          block(concrete, u0 - 0.05, u1 + 0.05, -GRILLE_DEPTH - 0.08, 0, y1, y1 + 0.05, '#7f9c93')
          block(concrete, u0, u1, -GRILLE_DEPTH, 0, y0 - 0.04, y0, '#8f9290')
        } else if (w.width < 1 && roll % 100 < 70) {
          const [u0, u1, y0, y1] = [w.x - 0.02, w.x + 0.8, y - 0.85, y - 0.25]
          wall(acs, [u0, -0.36], [u1, -0.36], y0, y1, [0, 0, 1, 1])
          wall(acs, [u0, 0], [u0, -0.36], y0, y1, [0.74, 0, 0.76, 1])
          wall(acs, [u1, -0.36], [u1, 0], y0, y1, [0.74, 0, 0.76, 1])
          slab(acs, u0, u1, -0.36, 0, y1, true)
        }
      })
    }

    const sign = signOf(b)
    if (!sign) continue
    const board = atlas.boards.get(sign.text)!
    const [u0, u1, y0, y1] = [0.35, width - 0.35, FLOOR_HEIGHT - 0.35, FLOOR_HEIGHT - 0.35 + BOARD_HEIGHT]
    wall(signs, [u0, -0.22], [u1, -0.22], y0, y1, board)
    const rim: UvRect = [board[0], board[1], board[0] + 0.004, board[1] + 0.004]
    wall(signs, [u0, 0], [u0, -0.22], y0, y1, rim)
    wall(signs, [u1, -0.22], [u1, 0], y0, y1, rim)
    addBlade(signs, b, atlas)
  }
  return { facades: [facades[0].build(), facades[1].build()], shops: shops.build(), concrete: concrete.build(), grilles: grilles.build(), airConditioners: acs.build(), signs: signs.build() }
}
