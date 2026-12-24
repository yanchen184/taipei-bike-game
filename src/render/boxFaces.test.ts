import * as THREE from 'three'
import { expect, test } from 'vitest'
import { pairFaces } from './boxFaces'

test('併組後六個面都還在，材質索引對應原本的面', () => {
  const box = pairFaces(new THREE.BoxGeometry(1, 2, 3))
  expect(box.groups).toEqual([
    { start: 0, count: 12, materialIndex: 0 },
    { start: 12, count: 12, materialIndex: 2 },
    { start: 24, count: 12, materialIndex: 4 },
  ])
  expect(box.index!.count).toBe(36)
})
