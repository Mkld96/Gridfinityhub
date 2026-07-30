import { getCombinedRotation } from '../modelOrientation/modelView.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { buildCutterTriangleMesh } from './buildCutterTriangleMesh.js'
import { generateBooleanCutout } from './generateBooleanCutout.js'

/**
 * Build worker input from current app model state (no React, no Manifold on main thread).
 */
export function buildBooleanCutoutJobInput({
  modelView,
  gridfinitySettings,
  positionOffset,
  binPreview,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  if (!modelView?.geometry) {
    throw new Error('Upload a model before generating a cutout.')
  }

  const rotation = getCombinedRotation(
    modelView.autoOrientation,
    modelView.userRotation,
  )

  const spec = computePreviewBinSpec(
    modelView.dimensionsNumeric,
    modelView.gridfinityRecommendation,
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
      previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
      geometry: modelView.geometry,
      orientationQuaternion: rotation,
    },
  )

  const previewForPlacement =
    binPreview?.visible === true
      ? binPreview
      : {
          visible: true,
          baseHeightMm: spec.baseHeightMm,
          wallHeightMm: spec.wallHeightMm,
          objectRecessMm: spec.objectRecessMm,
          widthMm: spec.widthMm,
          depthMm: spec.depthMm,
        }

  const cutter = buildCutterTriangleMesh(
    modelView.geometry,
    rotation,
    positionOffset,
    previewForPlacement,
  )

  return {
    block: buildGridfinityBlankBodyParams(spec, {
      undersideStyle: devUndersideStyle,
      exteriorFootprintProfile: devExteriorFootprintProfile,
      undersideHeightScale: devUndersideHeightScale,
      undersideVerticalDistribution: devUndersideVerticalDistribution,
      slopeInsetPerSide: devSlopeInsetPerSide,
    }),
    cutter,
  }
}

export async function runBooleanCutoutJob(params) {
  const input = buildBooleanCutoutJobInput(params)
  const { authoritativeGeometry, renderGeometry, blankDiagnostics } =
    await generateBooleanCutout(input)
  return {
    authoritativeGeometry,
    renderGeometry,
    blankDiagnostics,
    repairNotice: input.cutter?.diagnostics?.userNotice ?? null,
    cutterDiagnostics: input.cutter?.diagnostics ?? null,
  }
}
