import { describe, expect, test } from 'vitest'
import { CRASH_SPEED, isDown, restingBike, stepBike } from './bike'
import { ROAD_WIDTH, SIDEWALK, generateCity, roadCenter } from './city'
import { collidersNear, isFree, rectsOverlap, NEAR_REACH } from './collide'
import { createPlayer, enterCar, mountBike, stepPlayer, WALK_RADIUS } from './player'
import { BIKE_SPEC } from './vehicle'

const cities = [1, 20261009, 777].map(generateCity)

describe('路邊停放的車', () => {
  test('全在人行道上：不佔車道、不壓到建築，彼此不重疊', () => {
    for (const city of cities) {
      const lanes = ROAD_WIDTH / 2 - SIDEWALK
      expect(city.parked.length).toBeGreaterThan(500)
      for (const { rect: r } of city.parked) {
        for (let k = 0; k < 5; k++) {
          const c = roadCenter(k)
          if ((r.minX < c + lanes && r.maxX > c - lanes) || (r.minZ < c + lanes && r.maxZ > c - lanes)) throw new Error('停在車道上')
        }
        expect(city.buildings.some((b) => rectsOverlap(b.footprint, r))).toBe(false)
        expect(city.parked.filter((p) => p.kind !== 'scooter' && rectsOverlap(p.rect, r)).length).toBeLessThanOrEqual(1)
      }
    }
  })

  test('出生點與每一戶門口都沒有被擋住', () => {
    for (const city of cities) {
      expect(isFree(createPlayer(city).pos, WALK_RADIUS, city.colliders)).toBe(true)
      for (const home of city.homes) expect(isFree(home.door, WALK_RADIUS, city.colliders)).toBe(true)
    }
  })

  test('開局上計程車直直往前開，不會被路邊的車卡住', () => {
    for (const city of cities) {
      let player = enterCar(createPlayer(city))!
      const start = player.car.pos
      for (let k = 0; k < 180; k++) player = stepPlayer(player, { forward: 1, right: 0, run: false, handbrake: false, cameraYaw: 0 }, 1 / 60, city)
      expect(Math.hypot(player.car.pos.x - start.x, player.car.pos.z - start.z)).toBeGreaterThan(15)
    }
  })

  test('騎車撞上停著的汽車會摔車，而且不會穿過去', () => {
    const city = generateCity(20261009)
    const car = city.parked.find((p) => p.kind === 'car')!
    const along = { x: Math.sin(car.heading), z: Math.cos(car.heading) }
    // 從車道斜斜衝向車身側面
    const side = { x: -along.z, z: along.x }
    const start = [1, -1].map((s) => ({ x: car.pos.x + side.x * s * 4, z: car.pos.z + side.z * s * 4 })).find((p) => isFree(p, BIKE_SPEC.radius, city.colliders))!
    let bike = { ...restingBike({ pos: start, heading: Math.atan2(car.pos.x - start.x, car.pos.z - start.z) }), speed: 6 }
    let fell = false
    for (let k = 0; k < 120; k++) {
      bike = stepBike(bike, BIKE_SPEC, { forward: 1, right: 0, handbrake: false }, 1 / 60, city.colliders, [])
      fell ||= isDown(bike)
      expect(isFree(bike.pos, BIKE_SPEC.radius - 1e-6, [car.rect])).toBe(true)
    }
    expect(CRASH_SPEED).toBeLessThan(6)
    expect(fell).toBe(true)
  })

  test('走路也穿不過停著的機車', () => {
    const city = generateCity(20261009)
    const scooter = city.parked.find((p) => p.kind === 'scooter')!
    const out = { x: Math.sin(scooter.heading), z: Math.cos(scooter.heading) }
    let player = { ...mountBike(createPlayer(city), { pos: { x: scooter.pos.x + out.x * 3, z: scooter.pos.z + out.z * 3 }, heading: 0 }), mode: 'walk' as const }
    const input = { forward: 1, right: 0, run: true, handbrake: false, cameraYaw: Math.atan2(-out.x, -out.z) }
    for (let k = 0; k < 60; k++) player = { ...stepPlayer(player, input, 1 / 60, city), mode: 'walk' }
    expect(isFree(player.pos, WALK_RADIUS - 1e-6, [scooter.rect])).toBe(true)
    expect((player.pos.x - scooter.pos.x) * out.x + (player.pos.z - scooter.pos.z) * out.z).toBeGreaterThan(0)
  })

  test('附近障礙物索引：範圍內一個都不漏，順序不變', () => {
    const city = cities[0]!
    for (let k = 0; k < 200; k++) {
      const p = { x: (k * 37.3) % city.size, z: (k * 91.7) % city.size }
      const near = collidersNear(city.colliders, p)
      const area = { minX: p.x - NEAR_REACH, minZ: p.z - NEAR_REACH, maxX: p.x + NEAR_REACH, maxZ: p.z + NEAR_REACH }
      for (const r of city.colliders.filter((c) => rectsOverlap(c, area))) expect(near).toContain(r)
      expect(near).toEqual(city.colliders.filter((c) => near.includes(c)))
    }
  })
})
