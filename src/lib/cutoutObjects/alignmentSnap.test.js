import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { computeObjectWorldBounds } from './objectWorldBounds.js'
import {
  EQUAL_GAP_RELEASE_THRESHOLD_MM,
  EQUAL_GAP_SNAP_THRESHOLD_MM,
  findBestDragSnap,
  findEqualGapSnap,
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

describe('equal gap snap', () => {
  it('snaps the middle object to equal edge gaps on X', () => {
    const left = makeObject('a', { x: 0, size: 10 })
    const moving = makeObject('b', { x: 16.5, size: 10 })
    const right = makeObject('c', { x: 34, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [left, right].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const snap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })

    assert.ok(snap)
    assert.equal(snap.type, 'equalGap')
    assert.equal(snap.mode, 'middle')
    assert.equal(snap.axis, 'x')

    const snappedMoving = {
      ...moving,
      position: {
        ...moving.position,
        x: moving.position.x + snap.delta,
      },
    }
    const snappedBounds = computeObjectWorldBounds(snappedMoving, binPreview)
    const leftBounds = otherBounds[0]
    const rightBounds = otherBounds[1]
    const leftGap = snappedBounds.min.x - leftBounds.max.x
    const rightGap = rightBounds.min.x - snappedBounds.max.x

    assert.ok(Math.abs(leftGap - rightGap) <= 0.01)
    assert.ok(Math.abs(leftGap - snap.targetGap) <= 0.01)
  })

  it('uses physical edge gaps for different-size objects', () => {
    const left = makeObject('a', { x: 0, size: 8 })
    const right = makeObject('c', { x: 34, size: 6 })
    const leftBounds = computeObjectWorldBounds(left, binPreview)
    const rightBounds = computeObjectWorldBounds(right, binPreview)
    const movingWidth = 14
    const targetGap =
      (rightBounds.min.x - leftBounds.max.x - movingWidth) / 2
    const targetMovingMin = leftBounds.max.x + targetGap
    const probe = makeObject('b', { x: 0, size: 14 })
    const probeBounds = computeObjectWorldBounds(probe, binPreview)
    const moving = makeObject('b', {
      x: targetMovingMin - probeBounds.min.x + 1.0,
      size: 14,
    })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [left, right].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const snap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })

    assert.ok(snap)
    const snappedMoving = {
      ...moving,
      position: {
        ...moving.position,
        x: moving.position.x + snap.delta,
      },
    }
    const snappedBounds = computeObjectWorldBounds(snappedMoving, binPreview)
    const leftGap = snappedBounds.min.x - otherBounds[0].max.x
    const rightGap = otherBounds[1].min.x - snappedBounds.max.x
    assert.ok(Math.abs(leftGap - rightGap) <= 0.01)
  })

  it('continues an existing equal gap when placing a third object at the end', () => {
    const first = makeObject('a', { x: 0, size: 10 })
    const second = makeObject('b', { x: 15, size: 10 })
    const moving = makeObject('c', { x: 29.5, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [first, second].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const snap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })

    assert.ok(snap)
    assert.equal(snap.mode, 'continuationEnd')

    const existingGap = otherBounds[1].min.x - otherBounds[0].max.x
    assert.ok(Math.abs(snap.targetGap - existingGap) <= 0.01)
  })

  it('prefers equal spacing over center alignment in findBestDragSnap', () => {
    const left = makeObject('a', { x: 0, size: 10 })
    const moving = makeObject('b', { x: 16.5, size: 10 })
    const right = makeObject('c', { x: 34, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [left, right].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const snap = findBestDragSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })

    assert.equal(snap.type, 'equalGap')
  })

  it('does not infer equal spacing with only one neighbor', () => {
    const left = makeObject('a', { x: 0, size: 10 })
    const moving = makeObject('b', { x: 14, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [computeObjectWorldBounds(left, binPreview)]

    const snap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })

    assert.equal(snap, null)
  })

  it('supports equal spacing along Z', () => {
    const left = makeObject('a', { z: 0, size: 10 })
    const moving = makeObject('b', { z: 16.5, size: 10 })
    const right = makeObject('c', { z: 34, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [left, right].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const snap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['z'],
    })

    assert.ok(snap)
    assert.equal(snap.axis, 'z')
  })

  it('retains an active equal-gap snap until release threshold is exceeded', () => {
    const left = makeObject('a', { x: 0, size: 10 })
    const moving = makeObject('b', { x: 16.5, size: 10 })
    const right = makeObject('c', { x: 34, size: 10 })

    const movingBounds = computeObjectWorldBounds(moving, binPreview)
    const otherBounds = [left, right].map((object) =>
      computeObjectWorldBounds(object, binPreview),
    )

    const activeSnap = findEqualGapSnap({
      movingBounds,
      otherBoundsList: otherBounds,
      axes: ['x'],
    })
    assert.ok(activeSnap)

    const slightlyMoved = {
      ...movingBounds,
      min: { ...movingBounds.min, x: movingBounds.min.x + 1.0 },
      max: { ...movingBounds.max, x: movingBounds.max.x + 1.0 },
      center: { ...movingBounds.center, x: movingBounds.center.x + 1.0 },
    }

    const latched = findEqualGapSnap({
      movingBounds: slightlyMoved,
      otherBoundsList: otherBounds,
      axes: ['x'],
      activeSnap,
      releaseThresholdMm: EQUAL_GAP_RELEASE_THRESHOLD_MM,
      thresholdMm: EQUAL_GAP_SNAP_THRESHOLD_MM,
    })
    assert.ok(latched)

    const farMoved = {
      ...movingBounds,
      min: { ...movingBounds.min, x: movingBounds.min.x + 5.0 },
      max: { ...movingBounds.max, x: movingBounds.max.x + 5.0 },
      center: { ...movingBounds.center, x: movingBounds.center.x + 5.0 },
    }

    const released = findEqualGapSnap({
      movingBounds: farMoved,
      otherBoundsList: otherBounds,
      axes: ['x'],
      activeSnap,
      releaseThresholdMm: EQUAL_GAP_RELEASE_THRESHOLD_MM,
      thresholdMm: EQUAL_GAP_SNAP_THRESHOLD_MM,
    })
    assert.equal(released, null)
  })
})
