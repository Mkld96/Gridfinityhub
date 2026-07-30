import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'

/**
 * Stable key for blank-body inputs (excludes object placement / cutter).
 */
export function buildBlankBodyCacheKey(block) {
  if (!block) {
    return null
  }
  return JSON.stringify(block)
}

export function buildBlankBodyCacheKeyFromSpec(spec, devOptions = {}) {
  return buildBlankBodyCacheKey(
    buildGridfinityBlankBodyParams(spec, devOptions),
  )
}
