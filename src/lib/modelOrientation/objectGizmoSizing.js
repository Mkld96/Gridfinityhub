import * as THREE from 'three'
import { computeContentWorldBoundingBox } from './pivotPlacement.js'

/** TransformControls size multiplier (not mm — scales the helper mesh). */
export const TRANSFORM_GIZMO_SIZE_FACTOR = 0.01
export const TRANSFORM_GIZMO_SIZE_MIN = 0.55
export const TRANSFORM_GIZMO_SIZE_MAX = 1.25
export const DEFAULT_GIZMO_SIZE = 0.75

/**
 * Characteristic size (mm) from the displayed object world bounding box.
 */
export function computeObjectWorldMaxDimensionMm(
  geometry,
  quaternion,
  pivotOffset,
  placement,
) {
  const box = computeContentWorldBoundingBox(
    geometry,
    quaternion,
    pivotOffset,
    placement,
  )
  if (box.isEmpty()) {
    return 0
  }

  const size = box.getSize(new THREE.Vector3())
  return Math.max(size.x, size.y, size.z)
}

export function computeTransformGizmoSize(maxDimensionMm) {
  if (!Number.isFinite(maxDimensionMm) || maxDimensionMm <= 0) {
    return DEFAULT_GIZMO_SIZE
  }

  const scaled = maxDimensionMm * TRANSFORM_GIZMO_SIZE_FACTOR
  if (!Number.isFinite(scaled) || scaled <= 0) {
    return DEFAULT_GIZMO_SIZE
  }

  return THREE.MathUtils.clamp(
    scaled,
    TRANSFORM_GIZMO_SIZE_MIN,
    TRANSFORM_GIZMO_SIZE_MAX,
  )
}

export function logTransformGizmoDiagnostics({
  target,
  maxDimensionMm,
  gizmoSize,
  mode = 'translate',
}) {
  if (import.meta.env.DEV !== true) {
    return
  }

  const worldPosition = new THREE.Vector3()
  target?.getWorldPosition(worldPosition)

  console.info('[transform gizmo]', {
    targetExists: Boolean(target),
    targetVisible: target?.visible !== false,
    targetWorldPosition: target
      ? {
          x: worldPosition.x,
          y: worldPosition.y,
          z: worldPosition.z,
        }
      : null,
    maxDimensionMm,
    gizmoSize,
    gizmoVisible: Boolean(target) && gizmoSize > 0,
    mode,
  })
}
