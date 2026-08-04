import assert from 'node:assert/strict'
import * as THREE from 'three'
import { describe, it } from 'node:test'
import { finalizeUploadedCutoutObject } from './finalizeUploadedCutoutObject.js'
import { getObjectRotation } from './cutoutObjectState.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { clampHorizontalPositionOffset } from '../gridfinity/previewPlacementBounds.js'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }

function finalizePlacement(object, nextSettings) {
  const rotation = getObjectRotation(object)
  const resolvedRecessMm =
    nextSettings.previewObjectRecessMm ?? object.recessMm ?? 0
  const spec = computePreviewBinSpec(
    object.dimensionsNumeric,
    object.gridfinityRecommendation,
    {
      gridX: nextSettings.gridX,
      gridY: nextSettings.gridY,
      previewClearanceMm: nextSettings.previewClearanceMm,
      previewWallHeightMm: nextSettings.previewWallHeightMm,
      previewObjectRecessMm: resolvedRecessMm,
      geometry: object.geometry,
      orientationQuaternion: rotation,
    },
  )
  const binPreview = {
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    objectRecessMm: resolvedRecessMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  }
  const basePosition = resolveModelPlacement(object.geometry, rotation, binPreview)
  const clampedOffset = clampHorizontalPositionOffset(ZERO_OFFSET, {
    geometry: object.geometry,
    quaternion: rotation,
    basePosition,
    binPreview,
    previewClearanceMm: nextSettings.previewClearanceMm,
  })

  return {
    ...object,
    recessMm: resolvedRecessMm,
    clearanceMm: nextSettings.previewClearanceMm ?? object.clearanceMm ?? 0,
    position: { x: clampedOffset.x, y: 0, z: clampedOffset.z },
  }
}

describe('finalizeUploadedCutoutObject', () => {
  it('commits recess and placement before upload scheduling', () => {
    const geometry = new THREE.BoxGeometry(30, 60, 20)
    geometry.computeBoundingBox()

    const { object, gridfinitySettings, readiness } = finalizeUploadedCutoutObject({
      loadResult: {
        geometry,
        fileName: 'hammer.stl',
        objectUrl: 'blob:test',
      },
      finalizePlacement,
      autoGridSizeEnabled: true,
    })

    assert.equal(readiness.geometryReady, true)
    assert.equal(readiness.orientationReady, true)
    assert.equal(readiness.placementReady, true)
    assert.equal(readiness.settingsReady, true)
    assert.equal(object.recessMm, gridfinitySettings.previewObjectRecessMm)
    assert.ok(object.recessMm > 0)
    assert.ok(object.assetId)
    assert.ok(object.id)
  })
})
