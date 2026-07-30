import * as THREE from 'three'
import { PROTOTYPE_BIN_BASE_HEIGHT_MM } from './prototypeBinPreviewConfig.js'

/**
 * Feature anchors from named builder outputs (not bbox heuristics).
 */
export function computePrototypeFeatureAnchors({
  bin,
  lipMeta = null,
  feetBounds = null,
  assemblyBounds = null,
} = {}) {
  const lipCenterY = lipMeta?.hasGeometry ? lipMeta.centerY : null
  const lipTopY =
    lipMeta?.hasGeometry && Number.isFinite(lipMeta.placementYBase)
      ? lipMeta.placementYBase + (lipMeta.totalHeightMm ?? 0)
      : null

  const cavityFloorY = bin?.floorY ?? PROTOTYPE_BIN_BASE_HEIGHT_MM
  const cavityOpeningY =
    lipMeta?.hasGeometry && Number.isFinite(lipMeta.placementYBase)
      ? lipMeta.placementYBase
      : bin?.wallTopY ?? null

  const undersideCenterY = feetBounds
    ? (feetBounds.minY + feetBounds.maxY) / 2
    : assemblyBounds?.minY ?? 0

  return {
    lip: { x: 0, y: lipCenterY, z: 0 },
    cavityOpening: { x: 0, y: cavityOpeningY, z: 0 },
    cavityFloor: { x: 0, y: cavityFloorY, z: 0 },
    undersideFeet: { x: 0, y: undersideCenterY, z: 0 },
    lipProfileMarkers: lipMeta?.lipProfileMarkers ?? null,
    lipTopY,
    undersideMinY: feetBounds?.minY ?? assemblyBounds?.minY ?? null,
    meshMaxY: assemblyBounds?.maxY ?? null,
  }
}

const _box = new THREE.Box3()

export function measurePreviewRootWorldState(rootObject) {
  if (!rootObject) {
    return null
  }

  rootObject.updateWorldMatrix(true, true)
  _box.setFromObject(rootObject)

  const worldQuaternion = rootObject.getWorldQuaternion(new THREE.Quaternion())
  const worldScale = rootObject.getWorldScale(new THREE.Vector3())

  return {
    worldMinY: _box.min.y,
    worldMaxY: _box.max.y,
    worldMinX: _box.min.x,
    worldMaxX: _box.max.x,
    worldMinZ: _box.min.z,
    worldMaxZ: _box.max.z,
    rootRotation: [
      rootObject.rotation.x,
      rootObject.rotation.y,
      rootObject.rotation.z,
    ],
    rootScale: [worldScale.x, worldScale.y, worldScale.z],
    worldQuaternion: [
      worldQuaternion.x,
      worldQuaternion.y,
      worldQuaternion.z,
      worldQuaternion.w,
    ],
  }
}

export function worldStateToBox3(state) {
  if (!state) {
    return null
  }

  return new THREE.Box3(
    new THREE.Vector3(state.worldMinX, state.worldMinY, state.worldMinZ),
    new THREE.Vector3(state.worldMaxX, state.worldMaxY, state.worldMaxZ),
  )
}

export function assertPrototypeBinWorldOrientation(anchors, worldState) {
  const lipY = anchors?.lip?.y
  const undersideY = anchors?.undersideFeet?.y

  if (!Number.isFinite(lipY) || !Number.isFinite(undersideY)) {
    return null
  }

  if (lipY <= undersideY) {
    return 'Prototype bin orientation invalid: lip is not above underside.'
  }

  if (worldState && worldState.worldMaxY <= worldState.worldMinY) {
    return 'Prototype bin orientation invalid: empty or inverted world bounds.'
  }

  return null
}

export function logPrototypeWorldOrientation(label, payload) {
  console.info(`[Gridfinity prototype world orientation] ${label}`, payload)
}
