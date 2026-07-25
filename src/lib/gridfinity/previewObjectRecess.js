import * as THREE from 'three'
import { buildClearanceShellGeometry } from './buildClearanceShellGeometry.js'

/** Fraction of oriented object height recessed below the bin top opening (MVP default). */
export const PREVIEW_OBJECT_RECESS_RATIO = 0.4

/** Keep STL / clearance shell slightly above the bin floor top to reduce z-fighting. */
export const PREVIEW_FLOOR_CLEARANCE_MARGIN_MM = 0.35

const _scratchGeometry = new THREE.BufferGeometry()
const _vertex = new THREE.Vector3()

function sanitizeObjectHeight(objectHeightMm) {
  if (
    typeof objectHeightMm !== 'number' ||
    !Number.isFinite(objectHeightMm) ||
    objectHeightMm < 0
  ) {
    return 0
  }
  return objectHeightMm
}

/** Lowest world Y of the oriented model AABB bottom (before group position). */
export function computeOrientedModelMinY(geometry, quaternion) {
  if (!geometry || !quaternion) {
    return 0
  }

  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()
  return _scratchGeometry.boundingBox.min.y
}

/**
 * Lowest world Y among clearance-shell vertices after rotation (local shell + group quaternion).
 * Returns null when clearance is zero or shell cannot be built.
 */
export function computeClearanceShellMinRotatedY(
  geometry,
  quaternion,
  clearanceMm,
) {
  if (!geometry || !quaternion || clearanceMm <= 0) {
    return null
  }

  const shell = buildClearanceShellGeometry(geometry, clearanceMm)
  if (!shell) {
    return null
  }

  const positions = shell.attributes.position
  let minY = Infinity

  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyQuaternion(quaternion)
    if (_vertex.y < minY) {
      minY = _vertex.y
    }
  }

  shell.dispose()

  return Number.isFinite(minY) ? minY : null
}

/**
 * How much farther below the oriented model bottom the clearance shell extends (mm).
 */
export function computeShellExtensionBelowModelMm(
  geometry,
  quaternion,
  clearanceMm,
) {
  if (!geometry || !quaternion || clearanceMm <= 0) {
    return 0
  }

  const orientedModelMinY = computeOrientedModelMinY(geometry, quaternion)
  const shellMinRotatedY = computeClearanceShellMinRotatedY(
    geometry,
    quaternion,
    clearanceMm,
  )

  if (shellMinRotatedY === null) {
    return 0
  }

  return Math.max(0, orientedModelMinY - shellMinRotatedY)
}

/**
 * Recess limits from cavity depth, object height, floor margin, and optional clearance shell.
 *
 * Placement uses: modelBottomY = binTopY - recessMm (group Y chosen so oriented bbox bottom follows recess).
 * Lowest world Y = binTopY - recessMm - shellExtensionBelowModelMm.
 *
 * Require lowestY >= binFloorY + margin  =>
 *   recessMm <= binTopY - binFloorY - margin - shellExtensionBelowModelMm
 */
export function getPreviewObjectRecessLimits({
  objectHeightMm,
  binTopY,
  binFloorY,
  geometry = null,
  quaternion = null,
  previewClearanceMm = 0,
}) {
  const heightMm = sanitizeObjectHeight(objectHeightMm)
  const cavityDepthMm = Math.max(0, binTopY - binFloorY)
  const shellExtensionBelowModelMm = computeShellExtensionBelowModelMm(
    geometry,
    quaternion,
    previewClearanceMm,
  )
  const maxFromFloorMm = Math.max(
    0,
    cavityDepthMm -
      PREVIEW_FLOOR_CLEARANCE_MARGIN_MM -
      shellExtensionBelowModelMm,
  )
  const maxMm = Math.min(heightMm, maxFromFloorMm)

  return {
    minMm: 0,
    maxMm,
    shellExtensionBelowModelMm,
  }
}

export function clampPreviewObjectRecessMm(value, options) {
  const { minMm, maxMm } = getPreviewObjectRecessLimits(options)
  const parsed = Number.parseFloat(String(value))
  const heightMm = sanitizeObjectHeight(options.objectHeightMm)

  if (!Number.isFinite(parsed)) {
    return Math.min(maxMm, heightMm * PREVIEW_OBJECT_RECESS_RATIO)
  }

  return Math.min(maxMm, Math.max(minMm, parsed))
}

export function computeSuggestedObjectRecessMm(options) {
  const heightMm = sanitizeObjectHeight(options.objectHeightMm)
  return clampPreviewObjectRecessMm(
    heightMm * PREVIEW_OBJECT_RECESS_RATIO,
    options,
  )
}

export function computeMinAllowedWorldYMm(binFloorY) {
  return binFloorY + PREVIEW_FLOOR_CLEARANCE_MARGIN_MM
}

/**
 * Group Y for bin preview placement from recess (before hard floor clamp).
 * positionY + orientedModelMinY = binTopY - recessMm.
 */
export function computePreviewPlacementYMm(
  orientedModelMinY,
  binTopY,
  objectRecessMm,
) {
  return binTopY - orientedModelMinY - objectRecessMm
}
