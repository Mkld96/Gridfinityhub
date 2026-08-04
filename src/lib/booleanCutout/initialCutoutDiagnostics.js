import * as THREE from 'three'
import { extractObjectTransformFields } from '../project/transformHistory.js'
import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { computeCutoutOverlapSummary } from './cutoutOverlapSummary.js'
import {
  logInitialCutoutNoOp,
  logInitialVsMovedCutout,
  logInitialVsMovedCutoutFieldDiff,
} from './booleanSubtractionDiagnostics.js'
import { BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3 } from './booleanSubtractionInspection.js'
import { classifyBooleanSubtractionNoOp } from './booleanSubtractionInspection.js'
import { peekNormalizedCutterMesh } from './normalizedCutterCache.js'

const _vertex = new THREE.Vector3()
const _rotationMatrix = new THREE.Matrix4()
const _pivotMatrix = new THREE.Matrix4()
const _localMatrix = new THREE.Matrix4()
const _scaleMatrix = new THREE.Matrix4()
const _placementMatrix = new THREE.Matrix4()

function serializeQuaternion(quaternion) {
  return {
    x: quaternion?.x ?? 0,
    y: quaternion?.y ?? 0,
    z: quaternion?.z ?? 0,
    w: quaternion?.w ?? 1,
  }
}

function serializeBlankSettings(block) {
  if (!block) {
    return null
  }
  return {
    undersideStyle: block.undersideStyle ?? null,
    exteriorFootprintProfile: block.exteriorFootprintProfile ?? null,
    undersideHeightScale: block.undersideHeightScale ?? null,
    undersideVerticalDistribution:
      block.undersideVerticalDistribution?.id ??
      block.undersideVerticalDistribution ??
      null,
    slopeInsetPerSide: block.slopeInsetPerSide ?? null,
    gridX: block.gridX ?? null,
    gridY: block.gridY ?? null,
    wallHeightMm: block.wallHeightMm ?? null,
  }
}

function serializeBounds(bounds) {
  if (!bounds?.min || !bounds?.max) {
    return null
  }
  return {
    min: { ...bounds.min },
    max: { ...bounds.max },
  }
}

function computeSourceGeometryBounds(geometry, quaternion) {
  if (!geometry) {
    return null
  }

  const scratch = geometry.clone()
  scratch.applyQuaternion(quaternion)
  scratch.computeBoundingBox()
  const bounds = scratch.boundingBox
  scratch.dispose()

  if (!bounds) {
    return null
  }

  return serializeBounds({
    min: { x: bounds.min.x, y: bounds.min.y, z: bounds.min.z },
    max: { x: bounds.max.x, y: bounds.max.y, z: bounds.max.z },
  })
}

function computeNormalizedGeometryBounds(normalized) {
  const verts = normalized?.vertProperties
  if (!verts?.length) {
    return null
  }

  const bounds = {
    min: { x: Infinity, y: Infinity, z: Infinity },
    max: { x: -Infinity, y: -Infinity, z: -Infinity },
  }

  for (let i = 0; i < verts.length; i += 3) {
    const x = verts[i]
    const y = verts[i + 1]
    const z = verts[i + 2]
    if (x < bounds.min.x) bounds.min.x = x
    if (y < bounds.min.y) bounds.min.y = y
    if (z < bounds.min.z) bounds.min.z = z
    if (x > bounds.max.x) bounds.max.x = x
    if (y > bounds.max.y) bounds.max.y = y
    if (z > bounds.max.z) bounds.max.z = z
  }

  return serializeBounds(bounds)
}

function buildWorkerTransformMatrix({
  geometry,
  quaternion,
  positionOffset,
  binPreview,
  modelId,
  orientationRevision,
  scale,
}) {
  if (!geometry || !modelId) {
    return null
  }

  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  _pivotMatrix.makeTranslation(pivotOffset.x, pivotOffset.y, pivotOffset.z)
  _rotationMatrix.makeRotationFromQuaternion(quaternion)
  _localMatrix.copy(_pivotMatrix).multiply(_rotationMatrix)

  const sx = scale?.x ?? 1
  const sy = scale?.y ?? 1
  const sz = scale?.z ?? 1
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    _scaleMatrix.makeScale(sx, sy, sz)
    _localMatrix.multiply(_scaleMatrix)
  }

  const basePosition = resolveModelPlacement(geometry, quaternion, binPreview)
  _placementMatrix.makeTranslation(
    basePosition.x + (positionOffset?.x ?? 0),
    basePosition.y,
    basePosition.z + (positionOffset?.z ?? 0),
  )
  const matrix = _placementMatrix.clone().multiply(_localMatrix)

  return {
    orientationRevision: orientationRevision ?? 0,
    elements: matrix.elements.slice(),
  }
}

/**
 * @param {{
 *   phase: 'initial' | 'after-move',
 *   requestId: number,
 *   cutoutObjects: object[],
 *   trigger: string,
 *   fingerprint: string,
 *   jobInput: object,
 *   sourceGeometryReady?: boolean,
 *   subtractionInspection?: object | null,
 * }} options
 */
export function buildInitialVsMovedBooleanInputPayload({
  phase,
  requestId,
  cutoutObjects,
  trigger,
  fingerprint,
  jobInput,
  sourceGeometryReady = true,
  subtractionInspection = null,
}) {
  const object = cutoutObjects?.[0] ?? null
  const transform = extractObjectTransformFields(object)
  const overlap = computeCutoutOverlapSummary(jobInput)
  const rotation = object ? getObjectRotation(object) : null
  const orientationRevision = object?.meshRevision ?? object?.viewRevision ?? 0
  const binPreview = object
    ? {
        baseHeightMm: jobInput?.block?.baseHeightMm ?? 0,
        wallHeightMm: jobInput?.block?.wallHeightMm ?? 0,
        objectRecessMm: object.recessMm ?? 0,
        widthMm: jobInput?.block?.widthMm ?? 0,
        depthMm: jobInput?.block?.depthMm ?? 0,
      }
    : null
  const normalized = object
    ? peekNormalizedCutterMesh(object.id, orientationRevision, object.scale)
    : null

  return {
    phase,
    requestId,
    trigger,
    objectId: object?.id ?? null,
    assetId: object?.assetId ?? null,
    meshRevision: object?.meshRevision ?? 0,
    fingerprint,
    blankSettings: serializeBlankSettings(jobInput?.block),
    blankBounds: overlap.blankBounds,
    cutterBounds: overlap.cutterBounds,
    boundsOverlap: overlap.boundsOverlap,
    intersectionVolume:
      subtractionInspection?.intersectionVolume ?? overlap.intersectionVolume,
    removedVolume: subtractionInspection?.removedVolume ?? overlap.removedVolume,
    resultVolume: subtractionInspection?.resultVolume ?? null,
    position: transform?.position ?? [0, 0, 0],
    offsetX: transform?.position?.[0] ?? 0,
    offsetZ: transform?.position?.[2] ?? 0,
    recessMm: transform?.recessMm ?? 0,
    clearanceMm: object?.clearanceMm ?? 0,
    scale: transform?.scale ?? [1, 1, 1],
    autoOrientation: transform?.autoOrientation ?? [0, 0, 0, 1],
    userRotation: transform?.userRotation ?? [0, 0, 0, 1],
    sourceGeometryReady,
    viewRevision: object?.viewRevision ?? 0,
    sourceGeometryBounds: computeSourceGeometryBounds(object?.geometry, rotation),
    normalizedGeometryBounds: computeNormalizedGeometryBounds(normalized),
    workerTransformMatrix: object
      ? buildWorkerTransformMatrix({
          geometry: object.geometry,
          quaternion: rotation,
          positionOffset: object.position,
          binPreview,
          modelId: object.id,
          orientationRevision,
          scale: object.scale,
        })
      : null,
  }
}

function valuesEqual(a, b) {
  if (a === b) {
    return true
  }
  if (a == null || b == null) {
    return a === b
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-6
  }
  return JSON.stringify(a) === JSON.stringify(b)
}

export function diffInitialVsMovedCutoutPayloads(initialPayload, movedPayload) {
  const keys = [
    'trigger',
    'objectId',
    'assetId',
    'meshRevision',
    'fingerprint',
    'blankSettings',
    'blankBounds',
    'cutterBounds',
    'boundsOverlap',
    'intersectionVolume',
    'removedVolume',
    'resultVolume',
    'position',
    'offsetX',
    'offsetZ',
    'recessMm',
    'clearanceMm',
    'scale',
    'autoOrientation',
    'userRotation',
    'sourceGeometryReady',
    'viewRevision',
    'sourceGeometryBounds',
    'normalizedGeometryBounds',
    'workerTransformMatrix',
  ]

  const differingFields = []
  for (const key of keys) {
    if (!valuesEqual(initialPayload?.[key], movedPayload?.[key])) {
      differingFields.push({
        field: key,
        initial: initialPayload?.[key] ?? null,
        afterMove: movedPayload?.[key] ?? null,
      })
    }
  }

  return differingFields
}

export function logInitialVsMovedCutoutPair({
  initialPayload,
  movedPayload,
  uploadSessionId = null,
}) {
  logInitialVsMovedCutout({ uploadSessionId, ...initialPayload })
  logInitialVsMovedCutout({ uploadSessionId, ...movedPayload })

  const differingFields = diffInitialVsMovedCutoutPayloads(
    initialPayload,
    movedPayload,
  )
  if (differingFields.length > 0) {
    logInitialVsMovedCutoutFieldDiff({
      uploadSessionId,
      requestId: movedPayload.requestId,
      differingFields,
    })
  }

  return differingFields
}

export function logInitialCutoutNoOpFromInspection({
  requestId,
  trigger,
  inspection,
  uploadSessionId = null,
  transformMismatch = false,
}) {
  if (!inspection) {
    return null
  }

  const likelyCause = classifyBooleanSubtractionNoOp({
    ...inspection,
    transformMismatch,
  })

  if (inspection.removedVolume > BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return null
  }

  logInitialCutoutNoOp({
    uploadSessionId,
    requestId,
    trigger,
    boundsOverlap: inspection.boundsOverlap,
    intersectionVolume: inspection.intersectionVolume,
    removedVolume: inspection.removedVolume,
    likelyCause,
  })

  return likelyCause
}

/** @deprecated Use buildInitialVsMovedBooleanInputPayload */
export function buildInitialVsTransformCutoutPayload(options) {
  return buildInitialVsMovedBooleanInputPayload({
    ...options,
    phase: options.phase === 'after-transform' ? 'after-move' : options.phase,
  })
}

export function logInitialVsTransformCutout(payload) {
  logInitialVsMovedCutout({
    ...payload,
    phase: payload.phase === 'after-transform' ? 'after-move' : payload.phase,
  })
}

export function logCutoutOverlapSummary(payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[cutout-overlap-summary]', payload)
}
