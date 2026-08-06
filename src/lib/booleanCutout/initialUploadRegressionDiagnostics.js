import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { getAxisAlignedDimensions } from '../modelOrientation/transformMath.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import {
  getInitialPhase,
  getUploadPerfSessionId,
  getUploadOperationId,
} from '../performance/uploadCutoutPerf.js'
import {
  computeCutoutOverlapSummary,
  computeTriangleMeshBounds,
} from './cutoutOverlapSummary.js'

export function logInitialUploadRegression({
  phase,
  trigger = null,
  requestId = null,
  object = null,
  binPreview = null,
  jobInput = null,
  fingerprint = null,
  scheduleAttempted = null,
  scheduleAccepted = null,
  workerStarted = null,
  resultAccepted = null,
  rejectionReason = null,
  sourceGeometryReady = null,
  placementReady = null,
}) {
  if (!import.meta.env?.DEV) {
    return
  }

  const rotation = object ? getObjectRotation(object) : null
  const orientedBounds = object?.geometry
    ? getAxisAlignedDimensions(object.geometry, rotation)
    : null
  const placement = object?.geometry
    ? resolveModelPlacement(object.geometry, rotation, binPreview)
    : null
  const overlap = jobInput ? computeCutoutOverlapSummary(jobInput) : null
  const cutterBounds = jobInput?.cutters?.[0]
    ? computeTriangleMeshBounds(jobInput.cutters[0])
    : null

  console.info('[initial-upload-regression]', {
    phase,
    requestId,
    trigger,
    objectId: object?.id ?? null,
    assetId: object?.assetId ?? null,
    meshRevision: object?.meshRevision ?? 0,
    viewRevision: object?.viewRevision ?? 0,
    fingerprint,
    uploadSessionId: getUploadPerfSessionId(),
    uploadOperationId: getUploadOperationId(),
    initialPhase: getInitialPhase(),
    sourceGeometryReady,
    orientationReady: Boolean(rotation),
    placementReady,
    authoritativePosition: object?.position ?? null,
    autoOrientation: object?.autoOrientation
      ? {
          x: object.autoOrientation.x,
          y: object.autoOrientation.y,
          z: object.autoOrientation.z,
          w: object.autoOrientation.w,
        }
      : null,
    userRotation: object?.userRotation
      ? {
          x: object.userRotation.x,
          y: object.userRotation.y,
          z: object.userRotation.z,
          w: object.userRotation.w,
        }
      : null,
    composedQuaternion: rotation
      ? { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w }
      : null,
    orientedBounds: orientedBounds
      ? { x: orientedBounds.x, y: orientedBounds.y, z: orientedBounds.z }
      : null,
    computedVerticalOffset: placement?.y ?? null,
    cutterBounds,
    blankBounds: overlap?.blankBounds ?? null,
    boundsOverlap: overlap?.boundsOverlap ?? null,
    scheduleAttempted,
    scheduleAccepted,
    workerStarted,
    resultAccepted,
    rejectionReason,
  })
}
