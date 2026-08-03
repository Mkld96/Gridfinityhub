import {
  applySinglePositionPatchToObjects,
  extractObjectTransformFields,
  TRANSFORM_HISTORY_EPSILON,
} from './transformHistory.js'
import { buildCutoutGenerationFingerprintContext } from '../booleanCutout/booleanCutoutGenerationFingerprint.js'

export function resolveCenterModelTarget(enabledObjects, selectedObjectId) {
  if (!enabledObjects?.length) {
    return null
  }
  if (enabledObjects.length === 1) {
    return enabledObjects[0]
  }
  return (
    enabledObjects.find((object) => object.id === selectedObjectId) ?? null
  )
}

export function isAlreadyCenteredHorizontally(
  position,
  epsilon = TRANSFORM_HISTORY_EPSILON,
) {
  const offsetX = position?.x ?? 0
  const offsetZ = position?.z ?? 0
  return (
    Math.abs(offsetX) <= epsilon && Math.abs(offsetZ) <= epsilon
  )
}

export function buildCenteredHorizontalPosition(position) {
  return {
    ...(position ?? { x: 0, y: 0, z: 0 }),
    x: 0,
    z: 0,
  }
}

/**
 * Plans a center-model edit using the same cutout-object transform shape as gizmo commits.
 * Returns null when there is nothing to change.
 */
export function planCenterModelCommit({
  cutoutObjects,
  selectedObjectId,
  gridfinitySettings,
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  epsilon = TRANSFORM_HISTORY_EPSILON,
}) {
  const enabledObjects = (cutoutObjects ?? []).filter(
    (object) => object.enabled !== false,
  )
  const target = resolveCenterModelTarget(enabledObjects, selectedObjectId)
  if (!target) {
    return null
  }

  if (isAlreadyCenteredHorizontally(target.position, epsilon)) {
    return null
  }

  const previousTransform = extractObjectTransformFields(target)
  const centeredPosition = buildCenteredHorizontalPosition(target.position)
  const nextObjects = applySinglePositionPatchToObjects(
    cutoutObjects,
    target.id,
    centeredPosition,
  )
  const centeredObject =
    nextObjects.find((object) => object.id === target.id) ?? null
  const centeredTransform = extractObjectTransformFields(centeredObject)

  const fingerprintInput = {
    gridfinitySettings,
    devToolsEnabled,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  }

  const fingerprintBefore = buildCutoutGenerationFingerprintContext({
    cutoutObjects,
    ...fingerprintInput,
  })
  const fingerprintAfter = buildCutoutGenerationFingerprintContext({
    cutoutObjects: nextObjects,
    ...fingerprintInput,
  })

  return {
    objectId: target.id,
    previousTransform,
    centeredTransform,
    nextObjects,
    fingerprintBefore,
    fingerprintAfter,
    fingerprintsDiffer: fingerprintBefore !== fingerprintAfter,
  }
}
