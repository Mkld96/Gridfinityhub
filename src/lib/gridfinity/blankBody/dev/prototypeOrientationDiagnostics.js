import * as THREE from 'three'
import { getManifoldMeshBounds, getManifoldBounds } from '../manifoldMeshBounds.js'
import { PROTOTYPE_BIN_BASE_HEIGHT_MM } from './prototypeBinPreviewConfig.js'
import {
  GRIDFINITY_PREVIEW_ROTATION,
  GRIDFINITY_PREVIEW_SCALE,
  GRIDFINITY_PREVIEW_VIEW_DIRECTION,
  computePreviewCameraForBox,
} from '../../previewOrientation.js'

export {
  GRIDFINITY_PREVIEW_VIEW_DIRECTION as PROTOTYPE_PRODUCTION_VIEW_DIRECTION,
  computePreviewCameraForBox,
}

function meshBoundsFromVertProperties(vertProperties, numVert) {
  let minY = Infinity
  let maxY = -Infinity

  for (let i = 0; i < numVert; i += 1) {
    const y = vertProperties[i * 3 + 1]
    if (y < minY) {
      minY = y
    }
    if (y > maxY) {
      maxY = y
    }
  }

  return { minY, maxY }
}

function boundsFromMesh(mesh) {
  if (!mesh) {
    return null
  }

  if (typeof mesh.getMesh === 'function') {
    return getManifoldBounds(mesh)
  }

  return getManifoldMeshBounds(mesh)
}

/**
 * Orientation metrics for the prototype preview (Manifold Y-up, feet at minY).
 */
export function computePrototypeOrientationDiagnostics({
  mesh,
  previewMode,
  binFloorY = PROTOTYPE_BIN_BASE_HEIGHT_MM,
  lipMeta = null,
  featureAnchors = null,
} = {}) {
  const bounds = boundsFromMesh(mesh)
  const vertBounds =
    mesh?.vertProperties && mesh?.numVert
      ? meshBoundsFromVertProperties(mesh.vertProperties, mesh.numVert)
      : null

  const undersideMinY = bounds?.minY ?? vertBounds?.minY ?? null
  const meshMaxY = bounds?.maxY ?? vertBounds?.maxY ?? null
  const lipTopY =
    lipMeta?.hasGeometry && Number.isFinite(lipMeta.placementYBase)
      ? lipMeta.placementYBase + (lipMeta.totalHeightMm ?? 0)
      : meshMaxY

  const floorY = previewMode === 'full-bin' ? binFloorY : undersideMinY
  const meshCenterY =
    Number.isFinite(undersideMinY) && Number.isFinite(meshMaxY)
      ? (undersideMinY + meshMaxY) / 2
      : null

  return {
    axisConvention: '+Y up · feet/underside at minY · opening/lip at maxY',
    undersideMinY,
    binFloorY: previewMode === 'full-bin' ? binFloorY : null,
    lipTopY: lipMeta?.hasGeometry ? lipTopY : null,
    meshMaxY,
    meshCenterY,
    geometryUpright:
      Number.isFinite(undersideMinY) &&
      Number.isFinite(meshMaxY) &&
      undersideMinY < meshMaxY,
    productionPreviewRotation: [...GRIDFINITY_PREVIEW_ROTATION],
    productionPreviewScale: [...GRIDFINITY_PREVIEW_SCALE],
    prototypePreviewRotation: [...GRIDFINITY_PREVIEW_ROTATION],
    prototypePreviewScale: [...GRIDFINITY_PREVIEW_SCALE],
    featureAnchors,
  }
}

export function appendOrientationDiagnostics(infoPanel, orientation) {
  return {
    ...infoPanel,
    orientation,
  }
}

export function appendFeatureAnchors(infoPanel, featureAnchors) {
  return {
    ...infoPanel,
    featureAnchors,
  }
}

function spanForCamera({ widthMm = 42, depthMm = 42, totalHeightMm = 3.1, spanX = null }) {
  return Math.max(spanX ?? widthMm, depthMm, totalHeightMm)
}

/**
 * Production-style camera: view from GRIDFINITY_PREVIEW_VIEW_DIRECTION, target at mesh vertical center.
 */
export function computePrototypePreviewCamera({
  widthMm = 42,
  depthMm = 42,
  totalHeightMm = 3.1,
  spanX = null,
  targetY = null,
  gridHelperSize = null,
  gridDivisions = null,
}) {
  const box = new THREE.Box3(
    new THREE.Vector3(-widthMm / 2, 0, -depthMm / 2),
    new THREE.Vector3(widthMm / 2, totalHeightMm, depthMm / 2),
  )
  const centerY = targetY ?? totalHeightMm / 2
  box.min.y = 0
  box.max.y = totalHeightMm
  box.getCenter(new THREE.Vector3())
  const camera = computePreviewCameraForBox(box)
  if (!camera) {
    return null
  }

  return {
    ...camera,
    target: [0, centerY, 0],
    position: [
      camera.position[0],
      centerY + (camera.position[1] - camera.target[1]),
      camera.position[2],
    ],
    gridHelperSize: gridHelperSize ?? Math.max(120, spanForCamera({ widthMm, depthMm, totalHeightMm, spanX }) + 48),
    gridDivisions:
      gridDivisions ?? Math.max(14, Math.round(spanForCamera({ widthMm, depthMm, totalHeightMm, spanX }) / 8)),
  }
}

export function computeFullBinCamera(params) {
  const { totalHeightMm, widthMm, depthMm } = params
  return computePrototypePreviewCamera({
    widthMm,
    depthMm,
    totalHeightMm,
    targetY: totalHeightMm / 2,
  })
}

export function computeFullBinCompareCamera({
  widthMm,
  depthMm,
  totalHeightMm,
  gapMm = 12,
}) {
  const spanX = widthMm * 2 + gapMm
  return computePrototypePreviewCamera({
    widthMm,
    depthMm,
    totalHeightMm,
    spanX,
    targetY: totalHeightMm / 2,
    gridHelperSize: Math.max(160, spanX + 56),
    gridDivisions: Math.max(16, Math.round(spanX / 10)),
  })
}

export function computeLipOnlyCamera(totalHeightMm = 3.1, centerY = totalHeightMm / 2) {
  return computePrototypePreviewCamera({
    widthMm: 48,
    depthMm: 48,
    totalHeightMm,
    targetY: centerY,
    gridHelperSize: 80,
    gridDivisions: 16,
  })
}
