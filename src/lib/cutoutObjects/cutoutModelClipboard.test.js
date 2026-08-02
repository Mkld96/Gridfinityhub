import { strict as assert } from 'node:assert'
import { describe, it, beforeEach, afterEach } from 'node:test'
import * as THREE from 'three'
import {
  clearCutoutAssetRegistry,
  getCutoutAsset,
  registerCutoutAsset,
  releaseCutoutAsset,
} from './cutoutAssetRegistry.js'
import {
  clearCutoutModelClipboard,
  computePastePosition,
  copyCutoutObjectToClipboard,
  createCutoutObjectFromClipboard,
  hasCutoutModelClipboard,
  isCutoutModelCopyPasteEnabled,
  isTextEditingElement,
  nextDuplicateCutoutName,
  PASTE_OFFSET_MM,
} from './cutoutModelClipboard.js'

function makeObject(name = 'rounded cylenders') {
  const geometry = new THREE.BoxGeometry(10, 10, 10)
  const asset = registerCutoutAsset({
    geometry,
    sourceObjectUrl: null,
    sourceFileName: `${name}.stl`,
  })

  return {
    id: `object-${Math.random().toString(36).slice(2, 8)}`,
    assetId: asset.assetId,
    name,
    sourceFileName: `${name}.stl`,
    sourceObjectUrl: null,
    geometry,
    autoOrientation: new THREE.Quaternion(),
    userRotation: new THREE.Quaternion(),
    dimensionsMm: { x: '10', y: '10', z: '10' },
    dimensionsNumeric: { x: 10, y: 10, z: 10 },
    gridfinityRecommendation: { gridX: 1, gridY: 1, clearanceMm: 1 },
    viewRevision: 0,
    meshRevision: 0,
    position: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    recessMm: 2,
    clearanceMm: 1.5,
    visible: true,
    enabled: true,
  }
}

describe('cutout model copy/paste', () => {
  beforeEach(() => {
    clearCutoutModelClipboard()
    clearCutoutAssetRegistry()
  })

  afterEach(() => {
    clearCutoutModelClipboard()
    clearCutoutAssetRegistry()
  })

  it('enables copy/paste for panel open or multiple objects', () => {
    assert.equal(
      isCutoutModelCopyPasteEnabled({
        multipleObjectsPanelOpen: true,
        objectCount: 1,
      }),
      true,
    )
    assert.equal(
      isCutoutModelCopyPasteEnabled({
        multipleObjectsPanelOpen: false,
        objectCount: 2,
      }),
      true,
    )
    assert.equal(
      isCutoutModelCopyPasteEnabled({
        multipleObjectsPanelOpen: false,
        objectCount: 1,
      }),
      false,
    )
  })

  it('increments duplicate names', () => {
    assert.equal(nextDuplicateCutoutName('rounded cylenders', []), 'rounded cylenders copy')
    assert.equal(
      nextDuplicateCutoutName('rounded cylenders', [
        { name: 'rounded cylenders copy' },
      ]),
      'rounded cylenders copy 2',
    )
    assert.equal(
      nextDuplicateCutoutName('rounded cylenders copy', [
        { name: 'rounded cylenders copy' },
        { name: 'rounded cylenders copy 2' },
      ]),
      'rounded cylenders copy 3',
    )
  })

  it('offsets paste positions in X and Z', () => {
    assert.deepEqual(computePastePosition({ x: 0, y: 0, z: 0 }), {
      x: PASTE_OFFSET_MM,
      y: 0,
      z: PASTE_OFFSET_MM,
    })
  })

  it('reuses immutable geometry via asset id', () => {
    const source = makeObject()
    assert.equal(copyCutoutObjectToClipboard(source), true)
    assert.equal(hasCutoutModelClipboard(), true)

    const pasted = createCutoutObjectFromClipboard([source])
    assert.ok(pasted)
    assert.notEqual(pasted.id, source.id)
    assert.equal(pasted.assetId, source.assetId)
    assert.equal(pasted.geometry, source.geometry)
    assert.equal(pasted.name, 'rounded cylenders copy')
    assert.deepEqual(pasted.position, {
      x: PASTE_OFFSET_MM,
      y: 0,
      z: PASTE_OFFSET_MM,
    })
  })

  it('keeps clipboard valid after source object asset release', () => {
    const source = makeObject()
    copyCutoutObjectToClipboard(source)

    // Simulate deleting the source object while clipboard retains the asset.
    releaseCutoutAsset(source.assetId)
    assert.ok(getCutoutAsset(source.assetId))

    const pasted = createCutoutObjectFromClipboard([])
    assert.ok(pasted)
    assert.equal(pasted.geometry, source.geometry)
    assert.equal(pasted.name, 'rounded cylenders copy')
  })

  it('ignores text-editing targets for shortcut safety', () => {
    assert.equal(
      isTextEditingElement({
        tagName: 'INPUT',
        isContentEditable: false,
        closest: () => null,
      }),
      true,
    )
    assert.equal(
      isTextEditingElement({
        tagName: 'DIV',
        isContentEditable: false,
        closest: () => null,
      }),
      false,
    )
  })
})
