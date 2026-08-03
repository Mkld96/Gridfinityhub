import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { registerCutoutAsset } from '../cutoutObjects/cutoutAssetRegistry.js'
import {
  createProjectHistorySnapshot,
  ProjectHistoryManager,
  snapshotFingerprint,
} from './projectHistory.js'

function createObject(id) {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const asset = registerCutoutAsset({ geometry, sourceFileName: `${id}.stl` })
  return {
    id,
    assetId: asset.assetId,
    name: id,
    geometry,
    position: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    autoOrientation: new THREE.Quaternion(),
    userRotation: new THREE.Quaternion(),
    enabled: true,
    visible: true,
    recessMm: 0,
    clearanceMm: 1,
  }
}

describe('ProjectHistoryManager', () => {
  it('skips transaction commit when explicit snapshot matches base within epsilon', () => {
    const manager = new ProjectHistoryManager(10)
    const base = createProjectHistorySnapshot({
      cutoutObjects: [createObject('a')],
      gridfinitySettings: { gridX: 1 },
      autoGridSizeEnabled: true,
    })

    manager.beginTransaction(base)
    const nearlySame = createProjectHistorySnapshot({
      cutoutObjects: [
        {
          ...base.cutoutObjects[0],
          position: { x: 1e-7, y: 0, z: 0 },
        },
      ],
      gridfinitySettings: base.gridfinitySettings,
      autoGridSizeEnabled: true,
    })

    assert.equal(manager.commitTransaction(nearlySame), false)
    assert.equal(manager.undoStack.length, 0)
  })

  it('commits transaction from an explicit final snapshot', () => {
    const manager = new ProjectHistoryManager(10)
    const base = createProjectHistorySnapshot({
      cutoutObjects: [createObject('a')],
      gridfinitySettings: { gridX: 1 },
      autoGridSizeEnabled: true,
    })

    manager.beginTransaction(base)
    const moved = createProjectHistorySnapshot({
      cutoutObjects: [
        {
          ...base.cutoutObjects[0],
          position: { x: 5, y: 0, z: 0 },
        },
      ],
      gridfinitySettings: base.gridfinitySettings,
      autoGridSizeEnabled: true,
    })

    assert.equal(manager.commitTransaction(moved), true)
    assert.equal(manager.undoStack.length, 1)
    assert.equal(snapshotFingerprint(manager.undoStack[0]), snapshotFingerprint(base))
  })

  it('clears redo after a new edit', () => {
    const manager = new ProjectHistoryManager(10)
    const s0 = createProjectHistorySnapshot({
      cutoutObjects: [createObject('a')],
      gridfinitySettings: { gridX: 1 },
      autoGridSizeEnabled: true,
    })
    const s1 = createProjectHistorySnapshot({
      cutoutObjects: [
        {
          ...s0.cutoutObjects[0],
          position: { x: 2, y: 0, z: 0 },
        },
      ],
      gridfinitySettings: s0.gridfinitySettings,
      autoGridSizeEnabled: true,
    })

    manager.pushUndo(s0)
    const undone = manager.undo(s1)
    assert.ok(undone)
    assert.equal(manager.canRedo, true)

    manager.pushUndo(undone)
    assert.equal(manager.canRedo, false)
  })
})

describe('project history snapshot scope', () => {
  it('stores project edit state only and excludes viewport camera fields', () => {
    const snapshot = createProjectHistorySnapshot({
      cutoutObjects: [createObject('a')],
      gridfinitySettings: { gridX: 2, gridY: 2 },
      autoGridSizeEnabled: true,
    })

    assert.equal('camera' in snapshot, false)
    assert.equal('cameraPosition' in snapshot, false)
    assert.equal('orbitControlsTarget' in snapshot, false)
    assert.equal('viewState' in snapshot, false)
    assert.ok(Array.isArray(snapshot.cutoutObjects))
    assert.ok(snapshot.gridfinitySettings)
  })
})
