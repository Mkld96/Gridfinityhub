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

export function createModelViewState(geometry) {
  geometry.computeBoundingBox()

  const autoOrientation = computeAutoOrientationQuaternion(geometry)
  const userRotation = new THREE.Quaternion()
  const metrics = buildModelMetrics(geometry, autoOrientation, userRotation)

  return {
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
