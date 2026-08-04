import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { cutoutObjectToModelView } from '../cutoutObjects/cutoutObjectState.js'
import {
  DEFAULT_GRIDFINITY_SETTINGS,
  refreshPreviewPlacementFields,
} from '../gridfinity/gridfinitySettingsState.js'
import { createModelViewState } from '../modelOrientation/modelView.js'
import {
  createProjectHistorySnapshot,
  ProjectHistoryManager,
} from './projectHistory.js'
import { finalizeRestoredGridfinitySettings } from './finalizeRestoredGridfinitySettings.js'
import { applyRecessPatchToObjects } from './transformHistory.js'

function blankSettingsFromProject(previewObjectRecessMm = 8) {
  return {
    gridX: 2,
    gridY: 1,
    heightMm: 42,
    previewWallHeightMm: 20,
    previewObjectRecessMm,
    previewClearanceMm: 1.5,
  }
}

function createTestObject(id, recessMm = 8) {
  const geometry = new THREE.BoxGeometry(20, 30, 20)
  const modelView = createModelViewState(geometry, { modelId: id })
  return {
    id,
    name: id,
    geometry: modelView.geometry,
    autoOrientation: modelView.autoOrientation,
    userRotation: modelView.userRotation,
    dimensionsMm: modelView.dimensionsMm,
    dimensionsNumeric: modelView.dimensionsNumeric,
    gridfinityRecommendation: modelView.gridfinityRecommendation,
    viewRevision: 0,
    position: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    recessMm,
    clearanceMm: 1.5,
    enabled: true,
    visible: true,
  }
}

function mergeWithoutFinalize(blankSettings) {
  return {
    ...DEFAULT_GRIDFINITY_SETTINGS,
    ...blankSettings,
  }
}

function commitRecessEdit(cutoutObjects, gridfinitySettings, selectedObjectId, recessMm) {
  const selectedObject = cutoutObjects.find((object) => object.id === selectedObjectId)
  const nextObjects = applyRecessPatchToObjects(cutoutObjects, selectedObjectId, recessMm)
  const nextSettings = refreshPreviewPlacementFields(
    { ...gridfinitySettings, previewObjectRecessMm: recessMm },
    cutoutObjectToModelView(selectedObject),
  )
  return {
    cutoutObjects: nextObjects,
    gridfinitySettings: nextSettings,
  }
}

function isRecessControlEnabled(settings) {
  const recessMin = settings.previewObjectRecessMinMm ?? 0
  const recessMax = settings.previewObjectRecessMaxMm ?? 0
  return recessMax > recessMin
}

describe('finalizeRestoredGridfinitySettings', () => {
  it('leaves recess slider disabled when derived limits are not recomputed after restore', () => {
    const settings = mergeWithoutFinalize(blankSettingsFromProject(8))
    assert.equal(settings.previewObjectRecessMm, 8)
    assert.equal(isRecessControlEnabled(settings), false)
  })

  it('recomputes recess limits so the restored value is editable', () => {
    const object = createTestObject('obj-1', 8)
    const settings = finalizeRestoredGridfinitySettings(
      blankSettingsFromProject(8),
      [object],
      'obj-1',
    )

    assert.equal(settings.previewObjectRecessMm, 8)
    assert.equal(isRecessControlEnabled(settings), true)
    assert.ok(settings.previewObjectRecessMaxMm > settings.previewObjectRecessMinMm)
  })

  it('uses the selected object recess when loading another project', () => {
    const firstObject = createTestObject('obj-a', 8)
    const secondObject = createTestObject('obj-b', 4)
    const first = finalizeRestoredGridfinitySettings(
      blankSettingsFromProject(8),
      [firstObject],
      'obj-a',
    )
    const second = finalizeRestoredGridfinitySettings(
      blankSettingsFromProject(4),
      [secondObject],
      'obj-b',
    )

    assert.equal(first.previewObjectRecessMm, 8)
    assert.equal(second.previewObjectRecessMm, 4)
    assert.equal(isRecessControlEnabled(first), true)
    assert.equal(isRecessControlEnabled(second), true)
  })

  it('supports recess edit, undo, and redo after project restore', () => {
    const object = createTestObject('obj-1', 8)
    const restoredSettings = finalizeRestoredGridfinitySettings(
      blankSettingsFromProject(8),
      [object],
      'obj-1',
    )
    let cutoutObjects = [{ ...object, recessMm: restoredSettings.previewObjectRecessMm }]
    let gridfinitySettings = restoredSettings

    assert.equal(gridfinitySettings.previewObjectRecessMm, 8)
    assert.equal(cutoutObjects[0].recessMm, 8)

    const manager = new ProjectHistoryManager(10)
    const beforeEdit = createProjectHistorySnapshot({
      cutoutObjects,
      gridfinitySettings,
      autoGridSizeEnabled: true,
    })
    manager.pushUndo(beforeEdit)

    const edited = commitRecessEdit(cutoutObjects, gridfinitySettings, 'obj-1', 6)
    cutoutObjects = edited.cutoutObjects
    gridfinitySettings = edited.gridfinitySettings
    assert.equal(gridfinitySettings.previewObjectRecessMm, 6)
    assert.equal(cutoutObjects[0].recessMm, 6)

    const afterEdit = createProjectHistorySnapshot({
      cutoutObjects,
      gridfinitySettings,
      autoGridSizeEnabled: true,
    })
    const undone = manager.undo(afterEdit)
    assert.ok(undone)
    assert.equal(undone.gridfinitySettings.previewObjectRecessMm, 8)
    assert.equal(undone.cutoutObjects[0].recessMm, 8)

    const redone = manager.redo(undone)
    assert.ok(redone)
    assert.equal(redone.gridfinitySettings.previewObjectRecessMm, 6)
    assert.equal(redone.cutoutObjects[0].recessMm, 6)
  })

  it('falls back to the first object when no selected object is stored', () => {
    const object = createTestObject('obj-1', 5)
    const settings = finalizeRestoredGridfinitySettings(
      blankSettingsFromProject(5),
      [object],
      null,
    )

    assert.equal(settings.previewObjectRecessMm, 5)
    assert.equal(isRecessControlEnabled(settings), true)
  })
})
