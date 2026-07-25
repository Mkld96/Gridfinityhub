import * as THREE from 'three'
import {
  clampPreviewObjectRecessMm,
  computeMinAllowedWorldYMm,
  computePreviewPlacementYMm,
} from './previewObjectRecess.js'
import {
  getContentGroupPivotOffset,
  getPivotAdjustedMinY,
} from '../modelOrientation/pivotPlacement.js'

const _scratchGeometry = new THREE.BufferGeometry()

function computePlacementGroupYForRecess(
  geometry,
  quaternion,
  {
    baseHeightMm = 0,
    wallHeightMm = 0,
    objectRecessMm = 0,
  },
) {
  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()

  const orientedModelMinY = _scratchGeometry.boundingBox.min.y
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const pivotMinY = getPivotAdjustedMinY(geometry, quaternion, pivotOffset)

  const binTopY = baseHeightMm + wallHeightMm
  const binFloorY = baseHeightMm
  const minAllowedY = computeMinAllowedWorldYMm(binFloorY)

  let legacyPlacementY = computePreviewPlacementYMm(
    orientedModelMinY,
    binTopY,
    objectRecessMm,
  )
  const legacyBottomY = legacyPlacementY + orientedModelMinY

  if (legacyBottomY < minAllowedY) {
    legacyPlacementY = minAllowedY - orientedModelMinY
  }

  return legacyPlacementY + orientedModelMinY - pivotMinY
}

/**
 * Bin placement for: placementGroup.position + contentGroup(pivot, rotation) + mesh.
 * Horizontal centering lives only on contentGroup pivot; X/Z placement is bin center (0, 0).
 */
export function computeCenteredPlacementInBin(
  geometry,
  quaternion,
  binWidthMm,
  binDepthMm,
  {
    baseHeightMm = 0,
    wallHeightMm = 0,
    objectRecessMm = 0,
  } = {},
) {
  const placementY = computePlacementGroupYForRecess(geometry, quaternion, {
    baseHeightMm,
    wallHeightMm,
    objectRecessMm,
  })

  return new THREE.Vector3(0, placementY, 0)
}

/**
 * Inverse of recess-driven placement (same floor clamp as forward pass).
 * Dragging placementGroup down (lower Y) increases recessMm.
 */
export function computeRecessMmFromPlacementGroupY(
  geometry,
  quaternion,
  {
    baseHeightMm,
    wallHeightMm,
    previewClearanceMm = 0,
    objectHeightMm,
  },
  placementGroupY,
) {
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const pivotMinY = getPivotAdjustedMinY(geometry, quaternion, pivotOffset)
  const binTopY = baseHeightMm + wallHeightMm
  const binFloorY = baseHeightMm

  const legacyBottomY = placementGroupY + pivotMinY
  const rawRecessMm = binTopY - legacyBottomY

  return clampPreviewObjectRecessMm(rawRecessMm, {
    objectHeightMm,
    binTopY,
    binFloorY,
    geometry,
    quaternion,
    previewClearanceMm,
  })
}

export function computePlacementGroupYFromRecessMm(
  geometry,
  quaternion,
  binPlacementOptions,
  objectRecessMm,
) {
  return computePlacementGroupYForRecess(geometry, quaternion, {
    ...binPlacementOptions,
    objectRecessMm,
  })
}

export function getBinFootprintMm(gridX, gridY, gridUnitMm = 42) {
  return {
    widthMm: gridX * gridUnitMm,
    depthMm: gridY * gridUnitMm,
  }
}
