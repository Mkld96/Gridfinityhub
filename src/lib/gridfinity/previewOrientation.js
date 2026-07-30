import * as THREE from 'three'

/**
 * Interactive preview orientation for Gridfinity solids (Scene3D + dev prototypes).
 * Identity transform — same as BooleanCutoutMesh at the scene origin.
 * STL export may apply a separate export-only conversion; do not reuse that here.
 */
export const GRIDFINITY_PREVIEW_ROTATION = Object.freeze([0, 0, 0])

export const GRIDFINITY_PREVIEW_SCALE = Object.freeze([1, 1, 1])

/** Matches FitCameraToModel / Scene3D default diagonal view. */
export const GRIDFINITY_PREVIEW_VIEW_DIRECTION = Object.freeze([1, 0.75, 1])

const FIT_MARGIN = 1.35

export function applyGridfinityPreviewTransform(object3d) {
  const [rx, ry, rz] = GRIDFINITY_PREVIEW_ROTATION
  const [sx, sy, sz] = GRIDFINITY_PREVIEW_SCALE
  object3d.rotation.set(rx, ry, rz)
  object3d.scale.set(sx, sy, sz)
}

export function computePreviewCameraForBox(box3, {
  viewDirection = GRIDFINITY_PREVIEW_VIEW_DIRECTION,
  fov = 45,
  margin = FIT_MARGIN,
} = {}) {
  if (!box3 || box3.isEmpty()) {
    return null
  }

  const center = box3.getCenter(new THREE.Vector3())
  const size = box3.getSize(new THREE.Vector3())
  const radius = Math.max(size.x, size.y, size.z) * 0.5
  const direction = new THREE.Vector3(...viewDirection).normalize()
  const distance =
    Math.max(radius / Math.sin((fov * Math.PI) / 180 / 2), 1) * margin

  return {
    position: [
      center.x + direction.x * distance,
      center.y + direction.y * distance,
      center.z + direction.z * distance,
    ],
    target: [center.x, center.y, center.z],
    fov,
    near: Math.max(0.01, distance / 200),
    far: Math.max(600, distance * 25),
    gridHelperSize: Math.max(120, Math.max(size.x, size.z) + 48),
    gridDivisions: Math.max(14, Math.round(Math.max(size.x, size.z) / 8)),
  }
}

export function collectSceneTransformHierarchy(object3d) {
  const chain = []
  let current = object3d

  while (current) {
    chain.push({
      name: current.name || current.type,
      rotation: [current.rotation.x, current.rotation.y, current.rotation.z],
      scale: [current.scale.x, current.scale.y, current.scale.z],
      position: [current.position.x, current.position.y, current.position.z],
      quaternion: [
        current.quaternion.x,
        current.quaternion.y,
        current.quaternion.z,
        current.quaternion.w,
      ],
    })
    current = current.parent
  }

  return chain
}
