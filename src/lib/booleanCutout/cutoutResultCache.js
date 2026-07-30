import {
  createBooleanCutoutRenderGeometry,
  disposeBooleanCutoutGeometryPair,
} from './manifoldToThreeGeometry.js'
import { CUTOUT_RESULT_CACHE_MAX_SIZE } from './cutoutRegenerationConstants.js'

/**
 * Small LRU cache of plain THREE.BufferGeometry pairs keyed by settings fingerprint.
 * Stores clones so live refs and cache entries never share ownership.
 */
export class CutoutResultCache {
  constructor(maxSize = CUTOUT_RESULT_CACHE_MAX_SIZE) {
    this.maxSize = maxSize
    /** @type {Map<string, { authoritativeGeometry, renderGeometry }>} */
    this.entries = new Map()
  }

  peek(fingerprint) {
    return this.entries.get(fingerprint) ?? null
  }

  /**
   * Clone cached geometries for a new live result.
   */
  clone(fingerprint) {
    const hit = this.peek(fingerprint)
    if (!hit) {
      return null
    }

    this.entries.delete(fingerprint)
    this.entries.set(fingerprint, hit)

    const authoritativeGeometry = hit.authoritativeGeometry.clone()
    const renderGeometry = createBooleanCutoutRenderGeometry(authoritativeGeometry)
    return { authoritativeGeometry, renderGeometry }
  }

  set(fingerprint, pair) {
    if (this.entries.has(fingerprint)) {
      const previous = this.entries.get(fingerprint)
      this.entries.delete(fingerprint)
      disposeBooleanCutoutGeometryPair(previous)
    }

    const stored = {
      authoritativeGeometry: pair.authoritativeGeometry.clone(),
      renderGeometry: pair.renderGeometry.clone(),
    }

    this.entries.set(fingerprint, stored)

    while (this.entries.size > this.maxSize) {
      const oldestKey = this.entries.keys().next().value
      const oldest = this.entries.get(oldestKey)
      this.entries.delete(oldestKey)
      disposeBooleanCutoutGeometryPair(oldest)
    }
  }

  clear() {
    for (const entry of this.entries.values()) {
      disposeBooleanCutoutGeometryPair(entry)
    }
    this.entries.clear()
  }
}
