import * as THREE from 'three'
import { computeAutoOrientationQuaternion } from './computeAutoOrientation.js'
import { computeModelDimensions } from './dimensions.js'
import { recommendGridfinitySize } from '../gridfinity/recommendGridSize.js'
import {
  computePlacementPosition,
  computeWorldBoundingBox,
} from './transformMath.js'

export function getCombinedRotation(autoOrientation, userRotation) {
  return autoOrientation.clone().multiply(userRotation)
}

function buildModelMetrics(geometry, autoOrientation, userRotation) {
  const rotation = getCombinedRotation(autoOrientation, userRotation)
  const { numeric, formatted } = computeModelDimensions(geometry, rotation)

  return {
    dimensionsMm: formatted,
    dimensionsNumeric: numeric,
    gridfinityRecommendation: recommendGridfinitySize(numeric),
  }
}

const AXIS_VECTORS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
}

export function rotateUserModel90(modelViewState, axis) {
  const axisVector = AXIS_VECTORS[axis]
  if (!axisVector) {
    return modelViewState
  }

  const delta = new THREE.Quaternion().setFromAxisAngle(axisVector, Math.PI / 2)
  const userRotation = modelViewState.userRotation.clone().multiply(delta)
  const metrics = buildModelMetrics(
    modelViewState.geometry,
    modelViewState.autoOrientation,
    userRotation,
  )

  return {
    ...modelViewState,
    userRotation,
    dimensionsMm: metrics.dimensionsMm,
    dimensionsNumeric: metrics.dimensionsNumeric,
    gridfinityRecommendation: metrics.gridfinityRecommendation,
    viewRevision: modelViewState.viewRevision + 1,
  }
}

export function createModelId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }
  return `model-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function createModelViewState(
  geometry,
  { modelId = createModelId(), sourceObjectUrl = null, sourceFileName = null } = {},
) {
  geometry.computeBoundingBox()

  const autoOrientation = computeAutoOrientationQuaternion(geometry)
  const userRotation = new THREE.Quaternion()
  const metrics = buildModelMetrics(geometry, autoOrientation, userRotation)

  return {
    modelId,
    sourceObjectUrl,
    sourceFileName,
    geometry,
    autoOrientation,
    userRotation,
    dimensionsMm: metrics.dimensionsMm,
    dimensionsNumeric: metrics.dimensionsNumeric,
    gridfinityRecommendation: metrics.gridfinityRecommendation,
    viewRevision: 0,
  }
}

export function resetModelRotation(modelViewState) {
  const userRotation = new THREE.Quaternion()
  const metrics = buildModelMetrics(
    modelViewState.geometry,
    modelViewState.autoOrientation,
    userRotation,
  )

  return {
    ...modelViewState,
    userRotation,
    dimensionsMm: metrics.dimensionsMm,
    dimensionsNumeric: metrics.dimensionsNumeric,
    gridfinityRecommendation: metrics.gridfinityRecommendation,
    viewRevision: modelViewState.viewRevision + 1,
  }
}

export { computePlacementPosition, computeWorldBoundingBox }
