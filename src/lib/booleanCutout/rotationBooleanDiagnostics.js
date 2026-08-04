import * as THREE from 'three'
import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { getAxisAlignedDimensions } from '../modelOrientation/transformMath.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import {
  computeContentWorldBoundingBox,
  getContentGroupPivotOffset,
} from '../modelOrientation/pivotPlacement.js'
import {
  computeTriangleMeshBounds,
  computeCutoutOverlapSummary,
} from './cutoutOverlapSummary.js'
import { buildGuideCutterTransformMatch } from './guideCutterTransformMatch.js'

const BOUNDS_EPSILON = 0.001
const QUATERNION_EPSILON = 1e-4

let rotationOperationSequence = 0

/** @type {{ operationId: string, objectId: string, buttonAxis: string | null, fingerprintBefore: string | null } | null} */
let pendingRotationOperation = null

export function createRotationOperationId() {
  rotationOperationSequence += 1
  return `rotation-${rotationOperationSequence}-${Date.now()}`
}

export function setPendingRotationOperation(context) {
  pendingRotationOperation = context
}

export function getPendingRotationOperation() {
  return pendingRotationOperation
}

export function clearPendingRotationOperation() {
  pendingRotationOperation = null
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

function geometrySourceBounds(geometry) {
  if (!geometry) {
    return null
  }
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  return {
    min: { x: min.x, y: min.y, z: min.z },
    max: { x: max.x, y: max.y, z: max.z },
  }
}

function orientedBoundsFromGeometry(geometry, quaternion) {
  if (!geometry) {
    return null
  }
  const dims = getAxisAlignedDimensions(geometry, quaternion)
  return {
    size: { x: dims.x, y: dims.y, z: dims.z },
    height: dims.y,
  }
}

function quaternionPlain(quaternion) {
  return quaternion
    ? { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }
    : null
}

export function buildRotationBooleanInputSnapshot({
  object,
  binPreview = null,
  buttonAxis = null,
  angleDegrees = 90,
  fingerprint = null,
}) {
  if (!object?.geometry) {
    return null
  }

  const composedQuaternion = getObjectRotation(object)
  const pivotOffset = getContentGroupPivotOffset(object.geometry, composedQuaternion)
  const placement = resolveModelPlacement(object.geometry, composedQuaternion, binPreview)
  const computedVerticalOffset = placement?.y ?? null

  return {
    objectId: object.id,
    buttonAxis,
    angleDegrees,
    autoOrientation: quaternionPlain(object.autoOrientation),
    userRotation: quaternionPlain(object.userRotation),
    composedQuaternion: quaternionPlain(composedQuaternion),
    viewRevision: object.viewRevision ?? 0,
    meshRevision: object.meshRevision ?? 0,
    sourceBounds: geometrySourceBounds(object.geometry),
    normalizedBounds: orientedBoundsFromGeometry(object.geometry, composedQuaternion),
    orientedBounds: orientedBoundsFromGeometry(object.geometry, composedQuaternion),
    cutterHeight: orientedBoundsFromGeometry(object.geometry, composedQuaternion)?.height ?? null,
    recessMm: object.recessMm ?? 0,
    computedVerticalOffset,
    fingerprint,
    pivotOffset: { x: pivotOffset.x, y: pivotOffset.y, z: pivotOffset.z },
  }
}

export function logRotationBooleanInput({
  phase,
  operationId,
  object,
  binPreview = null,
  buttonAxis = null,
  angleDegrees = 90,
  fingerprint = null,
}) {
  if (!import.meta.env?.DEV) {
    return
  }

  const snapshot = buildRotationBooleanInputSnapshot({
    object,
    binPreview,
    buttonAxis,
    angleDegrees,
    fingerprint,
  })
  if (!snapshot) {
    return
  }

  console.info('[rotation-boolean-input]', {
    phase,
    operationId,
    ...snapshot,
  })
}

function boundsMatch(a, b) {
  if (!a || !b) {
    return false
  }
  const compare = (left, right) =>
    nearlyEqual(left.min.x, right.min.x) &&
    nearlyEqual(left.min.y, right.min.y) &&
    nearlyEqual(left.min.z, right.min.z) &&
    nearlyEqual(left.max.x, right.max.x) &&
    nearlyEqual(left.max.y, right.max.y) &&
    nearlyEqual(left.max.z, right.max.z)
  return compare(a, b)
}

function nearlyEqual(a, b) {
  return Math.abs(a - b) <= BOUNDS_EPSILON
}

function quaternionMatches(a, b) {
  if (!a || !b) {
    return false
  }
  const qa = a instanceof THREE.Quaternion ? a : new THREE.Quaternion(a.x, a.y, a.z, a.w)
  const qb = b instanceof THREE.Quaternion ? b : new THREE.Quaternion(b.x, b.y, b.z, b.w)
  return Math.abs(qa.dot(qb)) >= 1 - QUATERNION_EPSILON
}

export function logRotationWorkerOrientation({
  operationId,
  object,
  binPreview,
  cutter,
}) {
  if (!import.meta.env?.DEV || !object?.geometry) {
    return
  }

  const guideQuaternion = getObjectRotation(object)
  const workerQuaternion = guideQuaternion
  const transformMatch = buildGuideCutterTransformMatch({
    geometry: object.geometry,
    quaternion: guideQuaternion,
    positionOffset: object.position,
    binPreview,
  })

  const pivotOffset = getContentGroupPivotOffset(object.geometry, guideQuaternion)
  const guidePlacement = new THREE.Vector3(
    transformMatch.guidePosition[0],
    transformMatch.guidePosition[1],
    transformMatch.guidePosition[2],
  )
  const workerPlacement = new THREE.Vector3(
    transformMatch.workerPosition[0],
    transformMatch.workerPosition[1],
    transformMatch.workerPosition[2],
  )

  const guideWorldBox = computeContentWorldBoundingBox(
    object.geometry,
    guideQuaternion,
    pivotOffset,
    guidePlacement,
  )
  const workerWorldBounds = computeTriangleMeshBounds(cutter)
  const guideWorldBounds = boxToPlain(guideWorldBox)

  console.info('[rotation-worker-orientation]', {
    operationId,
    objectId: object.id,
    guideQuaternion: quaternionPlain(guideQuaternion),
    workerQuaternion: quaternionPlain(workerQuaternion),
    quaternionMatches: quaternionMatches(guideQuaternion, workerQuaternion),
    guideWorldBounds,
    workerWorldBounds,
    boundsMatch: boundsMatch(guideWorldBounds, workerWorldBounds),
    cutterBoundsAfterTransform: workerWorldBounds,
  })
}

export function logRotationOverlapCheck({
  operationId,
  objectId,
  shapeLabel,
  jobInput,
  noOpReason = null,
}) {
  if (!import.meta.env?.DEV) {
    return
  }

  const overlap = computeCutoutOverlapSummary(jobInput)
  console.info('[rotation-overlap-check]', {
    operationId,
    objectId,
    shapeLabel,
    boundsOverlap: overlap.boundsOverlap,
    intersectionVolume: overlap.intersectionVolume,
    cutterBounds: overlap.cutterBounds,
    blankBounds: overlap.blankBounds,
    noOpReason,
  })
}

export function logRotationRegenerationResult({
  operationId,
  fingerprintBefore,
  fingerprintAfter,
  requestId,
  acceptedSchedule,
  workerCompleted,
  resultAccepted,
  rejectionReason = null,
}) {
  if (!import.meta.env?.DEV) {
    return
  }

  console.info('[rotation-regeneration-result]', {
    operationId,
    fingerprintBefore,
    fingerprintAfter,
    fingerprintsDiffer: fingerprintBefore !== fingerprintAfter,
    requestId,
    acceptedSchedule,
    workerCompleted,
    resultAccepted,
    rejectionReason,
  })
}

/** @internal Test helper */
export function resetRotationBooleanDiagnosticsForTests() {
  rotationOperationSequence = 0
  pendingRotationOperation = null
}
