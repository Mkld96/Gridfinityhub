/**
 * Authoritative editor mode for instant GPU cutout preview.
 * Based on enabled cutout objects only — not selection or upload count.
 */
import { ENABLE_EXPERIMENTAL_STENCIL_CUTOUT } from './instantCutoutFeatureConfig.js'

export function isMultiObjectEditor(enabledObjectCount = 0) {
  return enabledObjectCount >= 2
}

/**
 * Mount instant-cutout owner as soon as multi-object mode has a stencil buffer.
 * Do NOT wait for closedProxyCount — proxies are prepared after mount.
 */
export function shouldMountInstantCutouts({
  isMultiObjectEditor: multiObjectEditor = false,
  stencilAvailable = true,
} = {}) {
  if (!ENABLE_EXPERIMENTAL_STENCIL_CUTOUT) {
    return false
  }
  return Boolean(multiObjectEditor && stencilAvailable)
}

/**
 * Whether masks + stencil blank may punch holes (proxies available).
 * Used for readiness diagnostics only — never for mounting.
 */
export function canRenderInstantCutouts({
  isMultiObjectEditor: multiObjectEditor = false,
  stencilAvailable = true,
  closedProxyCount = 0,
} = {}) {
  return Boolean(
    shouldMountInstantCutouts({
      isMultiObjectEditor: multiObjectEditor,
      stencilAvailable,
    }) && closedProxyCount > 0,
  )
}

/**
 * Whether the editor should attempt GPU stencil display holes.
 * Instant cutouts are multi-object only.
 */
export function shouldShowInstantCutouts({
  showInstantCutoutsSetting = true,
  enabledObjectCount = 0,
  hasCutoutObjects = false,
  stencilSupported = true,
} = {}) {
  if (!ENABLE_EXPERIMENTAL_STENCIL_CUTOUT) {
    return false
  }

  if (
    !showInstantCutoutsSetting ||
    !stencilSupported ||
    !hasCutoutObjects ||
    !isMultiObjectEditor(enabledObjectCount)
  ) {
    return false
  }

  return true
}

export function shouldRenderInstantCutoutForObject({
  isMultiObjectEditor: multiObjectEditor = false,
  showInstantCutouts = false,
  cutoutEnabled = true,
}) {
  if (!ENABLE_EXPERIMENTAL_STENCIL_CUTOUT) {
    return false
  }
  return Boolean(multiObjectEditor && showInstantCutouts && cutoutEnabled)
}
