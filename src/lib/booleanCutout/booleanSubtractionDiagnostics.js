import * as THREE from 'three'
import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { getAxisAlignedDimensions } from '../modelOrientation/transformMath.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import {
  computeContentWorldBoundingBox,
  getContentGroupPivotOffset,
} from '../modelOrientation/pivotPlacement.js'
import { getUploadOperationId } from '../performance/uploadCutoutPerf.js'
import {
  computeTriangleMeshBounds,
  serializeBoundsPlain,
} from './cutoutOverlapSummary.js'

const TRANSFORM_EPSILON = 0.001

/** @type {object | null} */
let lastInitialSubtractionSnapshot = null

function nearlyEqual(a, b) {
  return Math.abs(a - b) <= TRANSFORM_EPSILON
}

function vectorMatches(a, b) {
  return (
    nearlyEqual(a.x, b.x) &&
    nearlyEqual(a.y, b.y) &&
    nearlyEqual(a.z, b.z)
  )
}

function quaternionMatches(a, b) {
  if (!a || !b) {
    return false
  }
  const qa = a instanceof THREE.Quaternion ? a : new THREE.Quaternion(a.x, a.y, a.z, a.w)
  const qb = b instanceof THREE.Quaternion ? b : new THREE.Quaternion(b.x, b.y, b.z, b.w)
  return Math.abs(qa.dot(qb)) >= 1 - 1e-4
}

function boxToPlain(box) {
  if (!box || box.isEmpty?.()) {
    return null
  }
  return {
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z },
  }
}

function boundsMatch(a, b) {
  if (!a?.min || !b?.min) {
    return false
  }
  return (
    nearlyEqual(a.min.x, b.min.x) &&
    nearlyEqual(a.min.y, b.min.y) &&
    nearlyEqual(a.min.z, b.min.z) &&
    nearlyEqual(a.max.x, b.max.x) &&
    nearlyEqual(a.max.y, b.max.y) &&
    nearlyEqual(a.max.z, b.max.z)
  )
}

function quaternionPlain(quaternion) {
  return quaternion
    ? { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }
    : null
}

export function resolveSubtractionPhase(trigger) {
  if (
    trigger === 'upload-init-complete' ||
    trigger === 'fingerprint-effect:upload-first'
  ) {
    return 'initial'
  }
  return 'after-move'
}

/**
 * Authoritative guide vs worker placement using the same world-space contract as
 * computeContentWorldBoundingBox: placementGroup at base+offset, pivot baked in world box.
 */
export function buildAuthoritativeGuideWorkerTransform({
  geometry,
  quaternion,
  positionOffset,
  binPreview,
  workerCutter = null,
}) {
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const basePosition = resolveModelPlacement(geometry, quaternion, binPreview)
  const guidePlacement = new THREE.Vector3(
    basePosition.x + (positionOffset?.x ?? 0),
    basePosition.y,
    basePosition.z + (positionOffset?.z ?? 0),
  )

  const guideWorldBox = computeContentWorldBoundingBox(
    geometry,
    quaternion,
    pivotOffset,
    guidePlacement,
  )
  const guideWorldBounds = boxToPlain(guideWorldBox)
  const workerWorldBounds = workerCutter
    ? serializeBoundsPlain(computeTriangleMeshBounds(workerCutter))
    : null

  return {
    guidePosition: guidePlacement.toArray(),
    guideQuaternion: quaternion.toArray(),
    guideScale: [1, 1, 1],
    workerPosition: guidePlacement.toArray(),
    workerQuaternion: quaternion.toArray(),
    workerScale: [1, 1, 1],
    positionMatches: true,
    quaternionMatches: true,
    scaleMatches: true,
    guideWorldBounds,
    workerWorldBounds,
    worldBoundsMatch: boundsMatch(guideWorldBounds, workerWorldBounds),
    pivotOffset: { x: pivotOffset.x, y: pivotOffset.y, z: pivotOffset.z },
    basePosition: { x: basePosition.x, y: basePosition.y, z: basePosition.z },
  }
}

export function logBooleanSubtractionInspection(payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[boolean-subtraction-inspection]', {
    uploadOperationId: getUploadOperationId(),
    ...payload,
  })
}

export function logBooleanSubtractionInspectionMissing({
  requestId = null,
  trigger = null,
} = {}) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.warn('[boolean-subtraction-inspection-missing]', {
    requestId,
    trigger,
    diagnosticOnly: true,
  })
}

export function logBooleanSubtractionNoOp(payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[boolean-subtraction-no-op]', {
    uploadOperationId: getUploadOperationId(),
    ...payload,
  })
}

export function logGuideWorkerCutoutTransform({
  phase,
  objectId,
  transform,
  requestId = null,
  trigger = null,
}) {
  if (!import.meta.env?.DEV || !transform) {
    return
  }
  console.info('[guide-worker-cutout-transform]', {
    uploadOperationId: getUploadOperationId(),
    phase,
    objectId,
    requestId,
    trigger,
    guidePosition: transform.guidePosition,
    guideQuaternion: transform.guideQuaternion,
    guideScale: transform.guideScale,
    workerPosition: transform.workerPosition,
    workerQuaternion: transform.workerQuaternion,
    workerScale: transform.workerScale,
    positionMatches: transform.positionMatches,
    quaternionMatches: transform.quaternionMatches,
    scaleMatches: transform.scaleMatches,
    worldBoundsMatch: transform.worldBoundsMatch,
    guideWorldBounds: transform.guideWorldBounds,
    workerWorldBounds: transform.workerWorldBounds,
  })
}

export function buildInitialVsMovedSubtractionSnapshot({
  phase,
  requestId,
  trigger,
  object,
  binPreview,
  inspection,
  overlapSummary,
}) {
  if (!object?.geometry) {
    return null
  }
  const rotation = getObjectRotation(object)
  const placement = resolveModelPlacement(object.geometry, rotation, binPreview)
  const orientedBounds = getAxisAlignedDimensions(object.geometry, rotation)

  return {
    phase,
    requestId,
    trigger,
    composedQuaternion: quaternionPlain(rotation),
    position: { ...(object.position ?? { x: 0, y: 0, z: 0 }) },
    recessMm: object.recessMm ?? 0,
    computedVerticalOffset: placement?.y ?? null,
    orientedBounds: {
      x: orientedBounds.x,
      y: orientedBounds.y,
      z: orientedBounds.z,
    },
    cutterBounds: inspection?.cutterBounds ?? overlapSummary?.cutterBounds ?? null,
    blankBounds: inspection?.blankBounds ?? overlapSummary?.blankBounds ?? null,
    boundsOverlap:
      inspection?.boundsOverlap ?? overlapSummary?.boundsOverlap ?? null,
    intersectionVolume: inspection?.intersectionVolume ?? null,
    removedVolume: inspection?.removedVolume ?? null,
    resultTriangleCount: inspection?.resultTriangleCount ?? null,
    blankTriangleCount: inspection?.blankTriangleCount ?? null,
    subtractionChangedVolume: inspection?.subtractionChangedVolume ?? null,
    subtractionChangedTriangles: inspection?.subtractionChangedTriangles ?? null,
  }
}

export function logInitialVsMovedSubtraction(snapshot) {
  if (!import.meta.env?.DEV || !snapshot) {
    return
  }

  if (snapshot.phase === 'initial') {
    lastInitialSubtractionSnapshot = snapshot
  }

  console.info('[initial-vs-moved-subtraction]', {
    uploadOperationId: getUploadOperationId(),
    ...snapshot,
  })

  if (snapshot.phase !== 'initial' && lastInitialSubtractionSnapshot) {
    const initial = lastInitialSubtractionSnapshot
    const moved = snapshot
    const differences = []

    if (initial.boundsOverlap !== moved.boundsOverlap) {
      differences.push('boundsOverlap')
    }
    if (
      initial.intersectionVolume != null &&
      moved.intersectionVolume != null &&
      Math.abs(initial.intersectionVolume - moved.intersectionVolume) > 1
    ) {
      differences.push('intersectionVolume')
    }
    if (
      initial.removedVolume != null &&
      moved.removedVolume != null &&
      Math.abs(initial.removedVolume - moved.removedVolume) > 1
    ) {
      differences.push('removedVolume')
    }
    if (initial.computedVerticalOffset !== moved.computedVerticalOffset) {
      differences.push('computedVerticalOffset')
    }
    if (
      initial.position?.x !== moved.position?.x ||
      initial.position?.z !== moved.position?.z
    ) {
      differences.push('position')
    }
    if (initial.recessMm !== moved.recessMm) {
      differences.push('recessMm')
    }
    if (!boundsMatch(initial.cutterBounds, moved.cutterBounds)) {
      differences.push('cutterBounds')
    }

    if (differences.length > 0) {
      console.info('[initial-vs-moved-subtraction-diff]', {
        uploadOperationId: getUploadOperationId(),
        firstMeaningfulDifference: differences[0],
        differences,
        initial,
        moved,
      })
    }
  }
}

/** @internal */
export function resetBooleanSubtractionDiagnosticsForTests() {
  lastInitialSubtractionSnapshot = null
}
