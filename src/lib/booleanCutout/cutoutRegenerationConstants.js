/** Debounce before auto-regenerating boolean cutout after setting changes. */
export const CUTOUT_REGEN_DEBOUNCE_MS = 350

/** Trailing debounce while dragging range sliders. */
export const CUTOUT_REGEN_SLIDER_DEBOUNCE_MS = 450

/** Debounce after object transform edits settle. */
export const CUTOUT_REGEN_TRANSFORM_DEBOUNCE_MS = 300

/** Near-immediate regen for discrete control changes. */
export const CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS = 50

/** Max cached plain-mesh cutout results (no live Manifold objects). */
export const CUTOUT_RESULT_CACHE_MAX_SIZE = 5

/** @typedef {'preview' | 'generating' | 'ready' | 'error'} CutoutLifecycleState */

export const CutoutLifecycleState = {
  PREVIEW: 'preview',
  GENERATING: 'generating',
  READY: 'ready',
  ERROR: 'error',
}
