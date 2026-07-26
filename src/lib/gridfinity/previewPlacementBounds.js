import * as THREE from 'three'
import { getClearanceShellGeometry } from './buildClearanceShellGeometry.js'
import { PREVIEW_WALL_THICKNESS_MM } from './previewBinLayout.js'
import { computeWorldBoundingBox } from '../modelOrientation/transformMath.js'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'

const _vertex = new THREE.Vector3()

export function getPreviewInnerHalfExtentsMm(binPreview) {
  const wall = PREVIEW_WALL_THICKNESS_MM
  return {
    halfWidthMm: Math.max(0, (binPreview.widthMm - wall * 2) / 2),
    halfDepthMm: Math.max(0, (binPreview.depthMm - wall * 2) / 2),
  }
}

/**
 * World-axis X/Z extents of the model mesh and optional clearance shell at `worldPosition`.
 */
export function computeWorldXZExtentsMm(
  geometry,
  quaternion,
  worldPosition,
  clearanceMm = 0,
) {
  const modelBox = computeWorldBoundingBox(geometry, quaternion, worldPosition)

  let minX = modelBox.min.x
  let maxX = modelBox.max.x
  let minZ = modelBox.min.z
  let maxZ = modelBox.max.z

  if (clearanceMm > 0 && geometry) {
    const shell = getClearanceShellGeometry(geometry, clearanceMm)
    if (shell) {
      const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
      const positions = shell.attributes.position
      for (let i = 0; i < positions.count; i += 1) {
        _vertex.fromBufferAttribute(positions, i)
        _vertex.applyQuaternion(quaternion)
        _vertex.add(pivotOffset)
        _vertex.add(worldPosition)
        minX = Math.min(minX, _vertex.x)
        maxX = Math.max(maxX, _vertex.x)
        minZ = Math.min(minZ, _vertex.z)
        maxZ = Math.max(maxZ, _vertex.z)
      }
    }
  }

  return { minX, maxX, minZ, maxZ }
}

/**
 * Offset limits for X/Z clamp at auto-centered placement (stable during horizontal drags).
 */
export function getHorizontalOffsetClampLimits({
  geometry,
  quaternion,
  basePosition,
  binPreview,
  previewClearanceMm = 0,
}) {
  if (!binPreview?.visible || !geometry || !quaternion || !basePosition) {
    return null
  }

  const { halfWidthMm, halfDepthMm } = getPreviewInnerHalfExtentsMm(binPreview)
  const extents0 = computeWorldXZExtentsMm(
    geometry,
    quaternion,
    basePosition,
    previewClearanceMm,
  )

  return {
    minOffsetX: -halfWidthMm - extents0.minX,
    maxOffsetX: halfWidthMm - extents0.maxX,
    minOffsetZ: -halfDepthMm - extents0.minZ,
    maxOffsetZ: halfDepthMm - extents0.maxZ,
  }
}

function clampOffsetToLimits(offset, limits) {
  if (!limits) {
    return offset
  }

  return {
    x: Math.min(limits.maxOffsetX, Math.max(limits.minOffsetX, offset.x)),
    y: 0,
    z: Math.min(limits.maxOffsetZ, Math.max(limits.minOffsetZ, offset.z)),
  }
}

/**
 * Clamp manual horizontal offset so model + clearance shell stay inside inner walls.
 */
export function clampHorizontalPositionOffset(
  offset,
  {
    geometry,
    quaternion,
    basePosition,
    binPreview,
    previewClearanceMm = 0,
  },
) {
  const safeOffset = {
    x: Number.isFinite(offset.x) ? offset.x : 0,
    y: 0,
    z: Number.isFinite(offset.z) ? offset.z : 0,
  }

  const limits = getHorizontalOffsetClampLimits({
    geometry,
    quaternion,
    basePosition,
    binPreview,
    previewClearanceMm,
  })

  if (!limits) {
    return safeOffset
  }

  return clampOffsetToLimits(safeOffset, limits)
}
