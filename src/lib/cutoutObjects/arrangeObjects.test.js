import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  ALIGN_FEATURE,
  alignObjectsToPrimary,
  applyExactGap,
  computeSelectionMeasurements,
  distributeEqualCenters,
  distributeEqualGaps,
} from './arrangeObjects.js'
import {
  ALIGNMENT_SNAP_THRESHOLD_MM,
  findAlignmentSnap,
} from './alignmentSnap.js'

function makeObject(id, { x = 0, z = 0, size = 10 } = {}) {
  return {
    id,
    name: id,
    geometry: new THREE.BoxGeometry(size, size, size),
    autoOrientation: new THREE.Quaternion(),
    userRotation: new THREE.Quaternion(),
    recessMm: 0,
    position: { x, y: 0, z },
    enabled: true,
  }
}

const binPreview = {
  baseHeightMm: 7,
  wallHeightMm: 20,
  widthMm: 84,
  depthMm: 84,
  objectRecessMm: 0,
}

describe('arrangeObjects', () => {
  it('aligns X centers to the primary object', () => {
    const primary = makeObject('a', { x: 0, size: 10 })
    const secondary = makeObject('b', { x: 20, size: 10 })
    const patches = alignObjectsToPrimary({
      objects: [primary, secondary],
      selectedIds: ['a', 'b'],
      primaryId: 'a',
      axis: 'x',
      feature: ALIGN_FEATURE.CENTER,
      binPreview,
    })
    assert.ok(patches.has('b'))
    assert.ok(Math.abs(patches.get('b').position.x - 0) < 1e-6)
    assert.equal(patches.has('a'), false)
  })

  it('distributes equal centers with ends fixed', () => {
    const objects = [
      makeObject('a', { x: 0 }),
      makeObject('b', { x: 5 }),
      makeObject('c', { x: 30 }),
    ]
    const patches = distributeEqualCenters({
      objects,
      selectedIds: ['a', 'b', 'c'],
      axis: 'x',
      binPreview,
    })
    assert.ok(patches.has('b'))
    assert.ok(Math.abs(patches.get('b').position.x - 15) < 0.01)
    assert.equal(patches.has('a'), false)
    assert.equal(patches.has('c'), false)
  })

  it('applies exact non-negative X gaps', () => {
    const objects = [
      makeObject('a', { x: 0, size: 10 }),
      makeObject('b', { x: 12, size: 10 }),
    ]
    const patches = applyExactGap({
      objects,
      selectedIds: ['a', 'b'],
      axis: 'x',
      gapMm: 10,
      binPreview,
    })
    assert.ok(patches.has('b'))
    assert.ok(patches.get('b').position.x > 12)
  })

  it('reports two-object measurements', () => {
    const measurements = computeSelectionMeasurements({
      objects: [makeObject('a', { x: 0 }), makeObject('b', { x: 20 })],
      selectedIds: ['a', 'b'],
      binPreview,
    })
    assert.equal(measurements.count, 2)
    assert.ok(Math.abs(measurements.delta.x - 20) < 0.01)
    assert.ok(measurements.gaps.x > 0)
  })

  it('finds nearby center snaps within threshold', () => {
    const moving = {
      objectId: 'a',
      min: { x: -4, y: 0, z: -5 },
      max: { x: 6, y: 10, z: 5 },
      center: { x: 0.4, y: 5, z: 0 },
      size: { x: 10, y: 10, z: 10 },
    }
    const other = {
      objectId: 'b',
      min: { x: -8, y: 0, z: 10 },
      max: { x: 2, y: 10, z: 20 },
      center: { x: 0, y: 5, z: 15 },
      size: { x: 10, y: 10, z: 10 },
    }
    const snap = findAlignmentSnap({
      movingBounds: moving,
      otherBoundsList: [other],
      axes: ['x'],
      thresholdMm: ALIGNMENT_SNAP_THRESHOLD_MM,
    })
    assert.ok(snap)
    assert.equal(snap.axis, 'x')
    assert.equal(snap.feature, 'center')
  })
})
