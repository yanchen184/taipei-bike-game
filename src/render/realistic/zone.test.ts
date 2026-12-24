import { describe, expect, test } from 'vitest'
import { BLOCK_SIZE, ROAD_WIDTH, STRIDE, generateCity } from '../../sim/city'
import { generateCourse } from '../../sim/course'
import { TRIAL_SEGMENTS, frontagePoint, trialZone } from './zone'

const city = generateCity(20261009)
const zone = trialZone(city)
const nodes = generateCourse(city, 1).nodes

describe('試做路段', () => {
  test('長度在 300–500 m，從單人第一局起點開始', () => {
    expect(TRIAL_SEGMENTS * STRIDE).toBeGreaterThanOrEqual(300)
    expect(TRIAL_SEGMENTS * STRIDE).toBeLessThanOrEqual(500)
    for (const node of nodes.slice(0, TRIAL_SEGMENTS + 1)) expect(zone.contains(node)).toBe(true)
  })

  test('每段路至少一側有街景，臨街點都落在那段路旁', () => {
    for (let k = 0; k < TRIAL_SEGMENTS; k++) {
      const sides = zone.frontages.filter((f) => f.segment === k)
      expect(sides.length).toBeGreaterThan(0)
      const [a, b] = [nodes[k]!, nodes[k + 1]!]
      for (const f of sides) {
        const p = frontagePoint(f, BLOCK_SIZE / 2, 0)
        const across = a.x === b.x ? Math.abs(p.x - a.x) : Math.abs(p.z - a.z)
        expect(across).toBe(ROAD_WIDTH / 2)
      }
    }
  })

  test('範圍外的街廓維持原本的畫法', () => {
    expect(zone.blocks.length).toBeLessThan(city.blocks.length)
  })
})
