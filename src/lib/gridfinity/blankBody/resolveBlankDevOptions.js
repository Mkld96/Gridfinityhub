import { resolveExteriorFootprintProfile } from './binExteriorFootprint.js'
import {
  resolveUndersideHeightScale,
  resolveUndersideVerticalDistribution,
} from './undersideHeightScale.js'
import { resolveSlopeInsetPerSide } from './undersideSlopeInset.js'
import { resolveUndersideStyle } from './undersideProfileParams.js'

function passthroughDevOverride(devToolsEnabled, value) {
  return devToolsEnabled ? value : undefined
}

export function buildBlankDevJobOverrides({
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
} = {}) {
  return {
    undersideStyle: passthroughDevOverride(devToolsEnabled, devUndersideStyle),
    exteriorFootprintProfile: passthroughDevOverride(
      devToolsEnabled,
      devExteriorFootprintProfile,
    ),
    undersideHeightScale: passthroughDevOverride(
      devToolsEnabled,
      devUndersideHeightScale,
    ),
    undersideVerticalDistribution: passthroughDevOverride(
      devToolsEnabled,
      devUndersideVerticalDistribution,
    ),
    slopeInsetPerSide: passthroughDevOverride(
      devToolsEnabled,
      devSlopeInsetPerSide,
    ),
  }
}

/**
 * Normalized underside / footprint settings shared by blank mesh, boolean worker,
 * cache keys, fingerprints, and export.
 */
export function resolveBlankDevOptions({
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
} = {}) {
  const overrides = buildBlankDevJobOverrides({
    devToolsEnabled,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  })
  const undersideStyle = resolveUndersideStyle(overrides.undersideStyle)
  const distribution = resolveUndersideVerticalDistribution(
    overrides.undersideVerticalDistribution,
    undersideStyle,
  )

  return {
    undersideStyle,
    exteriorFootprintProfile: resolveExteriorFootprintProfile(
      overrides.exteriorFootprintProfile,
    ),
    undersideHeightScale: resolveUndersideHeightScale(
      overrides.undersideHeightScale,
      undersideStyle,
    ),
    undersideVerticalDistribution: distribution?.id ?? null,
    slopeInsetPerSide: resolveSlopeInsetPerSide(
      overrides.slopeInsetPerSide,
      undersideStyle,
    ),
  }
}
