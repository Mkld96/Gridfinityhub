import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  extractObjectTransformFields,
  objectTransformFieldsEqual,
  applySinglePositionPatchToObjects,
} from './transformHistory.js'

describe('transformHistory', () => {
  it('compares object transforms within epsilon', () => {
    const left = {
      objectId: 'a',
      position: [1, 0, 0],
      scale: [1, 1, 1],
      recessMm: 0,
      autoOrientation: [0, 0, 0, 1],
      userRotation: [0, 0, 0, 1],
    }
    const right = {
      ...left,
      position: [1 + 1e-7, 0, 0],
    }

    assert.equal(objectTransformFieldsEqual(left, right), true)
    assert.equal(objectTransformFieldsEqual(left, { ...left, position: [2, 0, 0] }), false)
  })

  it('extracts plain transform fields from cutout objects', () => {
    const object = {
      id: 'obj-1',
      position: { x: 3, y: 0, z: 4 },
      scale: { x: 2, y: 2, z: 2 },
      recessMm: 1.5,
      autoOrientation: new THREE.Quaternion(0, 0, 0, 1),
      userRotation: new THREE.Quaternion(0, 0, 0, 1),
    }

    assert.deepEqual(extractObjectTransformFields(object), {
      objectId: 'obj-1',
      position: [3, 0, 4],
      scale: [2, 2, 2],
      recessMm: 1.5,
      autoOrientation: [0, 0, 0, 1],
      userRotation: [0, 0, 0, 1],
    })
  })

  it('applies a single-object position patch immutably', () => {
    const objects = [
      {
        id: 'a',
        position: { x: 0, y: 0, z: 0 },
      },
      {
        id: 'b',
        position: { x: 1, y: 0, z: 1 },
      },
    ]

    const next = applySinglePositionPatchToObjects(objects, 'a', { x: 5, z: 6 })
    assert.equal(objects[0].position.x, 0)
    assert.equal(next[0].position.x, 5)
    assert.equal(next[0].position.z, 6)
    assert.equal(next[1].position.x, 1)
  })
})
