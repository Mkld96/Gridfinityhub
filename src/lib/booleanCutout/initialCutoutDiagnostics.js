import { extractObjectTransformFields } from '../project/transformHistory.js'
import { computeCutoutOverlapSummary } from './cutoutOverlapSummary.js'

function serializeQuaternion(quaternion) {
  return {
    x: quaternion?.x ?? 0,
    y: quaternion?.y ?? 0,
    z: quaternion?.z ?? 0,
    w: quaternion?.w ?? 1,
  }
}

/**
 * @param {{
 *   phase: 'initial' | 'after-transform',
 *   requestId: number,
 *   cutoutObjects: object[],
 *   trigger: string,
 *   fingerprint: string,
 *   jobInput: object,
 *   sourceGeometryReady?: boolean,
 * }} options
 */
export function buildInitialVsTransformCutoutPayload({
  phase,
  requestId,
  cutoutObjects,
  trigger,
  fingerprint,
  jobInput,
  sourceGeometryReady = true,
}) {
  const object = cutoutObjects?.[0] ?? null
  const transform = extractObjectTransformFields(object)
  const overlap = computeCutoutOverlapSummary(jobInput)

  return {
    phase,
    requestId,
    objectId: object?.id ?? null,
    sourceTrigger: trigger,
    fingerprint,
    authoritativeTransform: transform,
    offsetX: transform?.position?.[0] ?? 0,
    offsetZ: transform?.position?.[2] ?? 0,
    recessMm: transform?.recessMm ?? 0,
    clearanceMm: object?.clearanceMm ?? 0,
    scale: transform?.scale ?? [1, 1, 1],
    autoOrientation: transform?.autoOrientation ?? [0, 0, 0, 1],
    userRotation: transform?.userRotation ?? [0, 0, 0, 1],
    sourceGeometryReady,
    meshRevision: object?.meshRevision ?? 0,
    viewRevision: object?.viewRevision ?? 0,
    cutterBounds: overlap.cutterBounds,
    blankBounds: overlap.blankBounds,
    boundsOverlap: overlap.boundsOverlap,
    autoOrientationQuat: object
      ? serializeQuaternion(object.autoOrientation)
      : null,
    userRotationQuat: object ? serializeQuaternion(object.userRotation) : null,
  }
}

export function logInitialVsTransformCutout(payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[initial-vs-transform-cutout]', payload)
}

export function logCutoutOverlapSummary(payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[cutout-overlap-summary]', payload)
}
