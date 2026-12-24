import * as THREE from 'three'

type Point = readonly [number, number, number]
export type UvRect = readonly [u0: number, v0: number, u1: number, v1: number]

/** 把許多四邊形合成一個幾何；同材質的靜態物件一次畫完 */
export class GeometryBuilder {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly uv: number[] = []
  private readonly color: number[] = []
  private readonly index: number[] = []
  private readonly tint = new THREE.Color()

  /** corners 從外側看逆時針：左下、右下、右上、左上 */
  quad(corners: readonly [Point, Point, Point, Point], uvs: UvRect, color: THREE.ColorRepresentation = '#ffffff'): void {
    const [a, b, , d] = corners
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const n = e1.cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize()
    const start = this.position.length / 3
    const [u0, v0, u1, v1] = uvs
    this.tint.set(color)
    corners.forEach((p, k) => {
      this.position.push(...p)
      this.normal.push(n.x, n.y, n.z)
      this.uv.push(k === 1 || k === 2 ? u1 : u0, k >= 2 ? v1 : v0)
      this.color.push(this.tint.r, this.tint.g, this.tint.b)
    })
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }

  /** 朝上的水平矩形，UV 依世界座標每 tile 公尺重複一次 */
  floor(x0: number, z0: number, x1: number, z1: number, y: number, tile: number, color?: THREE.ColorRepresentation): void {
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [x0 / tile, -z1 / tile, x1 / tile, -z0 / tile], color)
  }

  /** 直立的牆：從外側看由左下 (x0,z0) 到右下 (x1,z1) */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, uvs: UvRect, color?: THREE.ColorRepresentation): void {
    this.quad([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], uvs, color)
  }

  /** 軸向方塊（不含底面），UV 依尺寸每 tile 公尺重複一次 */
  box(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tile: number, color?: THREE.ColorRepresentation): void {
    const [w, d, h] = [(x1 - x0) / tile, (z1 - z0) / tile, (y1 - y0) / tile]
    this.wall(x0, z1, x1, z1, y0, y1, [0, 0, w, h], color)
    this.wall(x1, z0, x0, z0, y0, y1, [0, 0, w, h], color)
    this.wall(x1, z1, x1, z0, y0, y1, [0, 0, d, h], color)
    this.wall(x0, z0, x0, z1, y0, y1, [0, 0, d, h], color)
    this.floor(x0, z0, x1, z1, y1, tile, color)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    g.setIndex(this.index)
    return g
  }
}
