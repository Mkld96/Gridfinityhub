import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { buildMultiObjectExportSnapshot } from './buildMultiObjectExportSnapshot.js'

function createObject(id, patch = {}) {
  return {
    id,
    name: `Object ${id}`,
    sourceFileName: `${id}.stl`,
    geometry: new THREE.BoxGeometry(10, 10, 10),
    autoOrientation: new THREE.Quaternion(),
    userRotation: new THREE.Quaternion(),
    dimensionsNumeric: { x: 20, y: 20, z: 20 },
    viewRevision: 1,
    meshRevision: 2,
    position: { x: 1, y: 0, z: 2 },
    scale: { x: 1, y: 1, z: 1 },
    recessMm: 0.5,
    clearanceMm: 0.2,
    enabled: true,
    ...patch,
  }
}

describe('buildMultiObjectExportSnapshot', () => {
  it('captures only enabled objects with cloned transforms', () => {
    const cutoutObjects = [
      createObject('a'),
      createObject('b', { enabled: false, position: { x: 9, y: 0, z: 9 } }),
    ]
    const gridfinitySettings = {
      gridX: 2,
      gridY: 1,
      previewWallHeightMm: 20,
      previewClearanceMm: 1,
      previewObjectRecessMm: 0,
    }

    const snapshot = buildMultiObjectExportSnapshot({
      cutoutObjects,
      gridfinitySettings,
    })

    assert.equal(snapshot.enabledObjectCount, 1)
    assert.deepEqual(snapshot.objectIds, ['a'])
    assert.equal(snapshot.cutoutObjects[0].position.x, 1)
    assert.equal(snapshot.cutoutObjects[0].meshRevision, 2)
    assert.equal(snapshot.gridfinitySettings.gridX, 2)
    assert.ok(snapshot.blankFingerprint)
    assert.ok(snapshot.fingerprint)

    cutoutObjects[0].position.x = 99
    assert.equal(snapshot.cutoutObjects[0].position.x, 1)
  })

  it('changes fingerprint when an enabled object transform changes', () => {
    const gridfinitySettings = {
      gridX: 1,
      gridY: 1,
      previewWallHeightMm: 12,
      previewClearanceMm: 1,
      previewObjectRecessMm: 0,
    }

    const first = buildMultiObjectExportSnapshot({
      cutoutObjects: [createObject('a'), createObject('b')],
      gridfinitySettings,
    })
    const second = buildMultiObjectExportSnapshot({
      cutoutObjects: [
        createObject('a'),
        createObject('b', { position: { x: 5, y: 0, z: 0 } }),
      ],
      gridfinitySettings,
    })

    assert.notEqual(first.fingerprint, second.fingerprint)
  })
})
