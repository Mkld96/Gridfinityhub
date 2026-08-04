import { GRIDFINITY_BLANK_GENERATOR } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { resolveBlankDevOptions } from '../gridfinity/blankBody/resolveBlankDevOptions.js'

function serializeQuaternionForFingerprint(quaternion) {
  return {
    x: quaternion?.x ?? 0,
    y: quaternion?.y ?? 0,
    z: quaternion?.z ?? 0,
    w: quaternion?.w ?? 1,
  }
}

function serializeCutoutObjectForFingerprint(object) {
  return {
    id: object.id,
    viewRevision: object.viewRevision ?? 0,
    meshRevision: object.meshRevision ?? 0,
    offsetX: object.position?.x ?? 0,
    offsetZ: object.position?.z ?? 0,
    scaleX: object.scale?.x ?? 1,
    scaleY: object.scale?.y ?? 1,
    scaleZ: object.scale?.z ?? 1,
    recessMm: object.recessMm ?? 0,
    clearanceMm: object.clearanceMm ?? 0,
    enabled: object.enabled !== false,
    autoOrientation: serializeQuaternionForFingerprint(object.autoOrientation),
    userRotation: serializeQuaternionForFingerprint(object.userRotation),
  }
}

/**
 * Stable key for inputs that affect boolean cutout generation (not camera/selection).
 */
export function buildBooleanCutoutGenerationFingerprint({
  cutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  const enabledObjects = (cutoutObjects ?? [])
    .filter((object) => object.enabled !== false)
    .map(serializeCutoutObjectForFingerprint)
    .sort((a, b) => a.id.localeCompare(b.id))

  return JSON.stringify({
    blankGenerator: GRIDFINITY_BLANK_GENERATOR,
    undersideStyle: devUndersideStyle ?? null,
    exteriorFootprintProfile: devExteriorFootprintProfile ?? null,
    undersideHeightScale: devUndersideHeightScale ?? null,
    undersideVerticalDistribution: devUndersideVerticalDistribution ?? null,
    slopeInsetPerSide: devSlopeInsetPerSide ?? null,
    objects: enabledObjects,
    gridX: gridfinitySettings?.gridX,
    gridY: gridfinitySettings?.gridY,
    previewWallHeightMm: gridfinitySettings?.previewWallHeightMm,
  })
}

/**
 * Same fingerprint normalization as useCutoutRegeneration (dev fields gated by devToolsEnabled).
 */
export function buildCutoutGenerationFingerprintContext({
  cutoutObjects,
  gridfinitySettings,
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  const blankDevOptions = resolveBlankDevOptions({
    devToolsEnabled,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  })

  return buildBooleanCutoutGenerationFingerprint({
    cutoutObjects,
    gridfinitySettings,
    devUndersideStyle: blankDevOptions.undersideStyle,
    devExteriorFootprintProfile: blankDevOptions.exteriorFootprintProfile,
    devUndersideHeightScale: blankDevOptions.undersideHeightScale,
    devUndersideVerticalDistribution: blankDevOptions.undersideVerticalDistribution,
    devSlopeInsetPerSide: blankDevOptions.slopeInsetPerSide,
  })
}

/** @deprecated Use cutoutObjects-based fingerprint. */
export function buildLegacySingleModelFingerprint({
  modelId,
  viewRevision,
  positionOffset,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  return buildBooleanCutoutGenerationFingerprint({
    cutoutObjects: [
      {
        id: modelId,
        viewRevision: viewRevision ?? 0,
        meshRevision: 0,
        position: positionOffset,
        scale: { x: 1, y: 1, z: 1 },
        recessMm: gridfinitySettings?.previewObjectRecessMm,
        clearanceMm: gridfinitySettings?.previewClearanceMm,
        enabled: true,
      },
    ],
    gridfinitySettings,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  })
}

export function isBooleanCutoutResultStale(storedFingerprint, currentFingerprint) {
  if (!storedFingerprint || !currentFingerprint) {
    return true
  }
  return storedFingerprint !== currentFingerprint
}
