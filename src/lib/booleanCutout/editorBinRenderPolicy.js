import { GeometryMode } from './geometryMode.js'

/**
 * Authoritative editor bin render source.
 * Single-object mode always resolves to single-exact or single-blank.
 */

/** Diagnostic-only: warn once if first blank never arrives. */
export const EDITOR_BIN_BLANK_STUCK_MS = 2500

export const EditorBinPolicyState = {
  VALID_VISIBLE_BIN: 'valid-visible-bin',
  EXPECTED_INITIAL_LOADING: 'expected-initial-loading',
  VIOLATION_MISSING_BIN: 'violation-missing-bin',
  VIOLATION_DUPLICATE_BIN: 'violation-duplicate-bin',
}

export function isUsableBinGeometry(geometry) {
  return Boolean(geometry?.attributes?.position?.count)
}

export function isGeometryDisposed(geometry) {
  if (!geometry) {
    return false
  }
  return !geometry.attributes?.position
}

export function getEditorBinRenderSource({
  enabledObjectCount = 0,
  exactResultGeometry = null,
}) {
  if (enabledObjectCount >= 2) {
    return 'multi-blank'
  }

  if (enabledObjectCount === 1) {
    if (isUsableBinGeometry(exactResultGeometry)) {
      return 'single-exact'
    }
    return 'single-blank'
  }

  return 'none'
}

/**
 * Runtime guard — single-object mode must never resolve to "none".
 */
export function coerceEditorBinRenderSource(params = {}) {
  const source = getEditorBinRenderSource(params)
  const { enabledObjectCount = 0 } = params

  if (enabledObjectCount >= 1 && source === 'none') {
    if (import.meta.env.DEV) {
      console.warn(
        '[editor-bin-render-policy] impossible render source "none" for enabled objects; falling back',
        { enabledObjectCount },
      )
    }
    return enabledObjectCount >= 2 ? 'multi-blank' : 'single-blank'
  }

  return source
}

export function resolveActiveBinGeometry({
  selectedRenderSource = 'none',
  exactResultGeometry = null,
  blankGeometry = null,
  retainedGeometry = null,
}) {
  let preferred = null

  switch (selectedRenderSource) {
    case 'single-exact':
      preferred = exactResultGeometry
      break
    case 'single-blank':
    case 'multi-blank':
      preferred = blankGeometry
      break
    default:
      preferred = null
  }

  if (isUsableBinGeometry(preferred)) {
    return preferred
  }

  if (isUsableBinGeometry(retainedGeometry)) {
    return retainedGeometry
  }

  return null
}

/** @deprecated Use resolveActiveBinGeometry */
export function resolveEditorBinDisplayGeometry(params = {}) {
  return resolveActiveBinGeometry({
    selectedRenderSource: params.renderSource,
    exactResultGeometry: params.exactResultGeometry,
    blankGeometry: params.blankGeometry,
    retainedGeometry: params.retainedGeometry,
  })
}

/** @deprecated Use getEditorBinRenderSource */
export function resolveVisibleBinSource(params = {}) {
  return getEditorBinRenderSource({
    enabledObjectCount: params.enabledObjectCount,
    exactResultGeometry: params.exactResultGeometry,
  })
}

/**
 * Exact-result lifecycle for diagnostics and UI — never "stale" when no geometry exists.
 */
export function deriveExactResultStatus({
  enabledObjectCount = 0,
  exactResultGeometry = null,
  isExactOutOfDate = false,
  isGenerating = false,
  geometryMode = GeometryMode.INTERACTIVE,
  generationFailed = false,
} = {}) {
  const exists = isUsableBinGeometry(exactResultGeometry)

  if (enabledObjectCount === 0) {
    return 'none'
  }

  if (generationFailed || geometryMode === GeometryMode.ERROR) {
    return exists ? 'stale' : 'failed'
  }

  if (exists) {
    if (isExactOutOfDate) {
      return 'stale'
    }
    return 'ready'
  }

  if (isGenerating || geometryMode === GeometryMode.GENERATING_EXACT) {
    return 'pending'
  }

  return 'pending'
}

export function findEditorBinMesh(scene) {
  let editorBinMesh = null

  scene?.traverse?.((object) => {
    if (object?.name !== 'editor-bin-mesh' || object.type !== 'Group') {
      return
    }

    for (const child of object.children ?? []) {
      if (child?.type === 'Mesh') {
        editorBinMesh = child
        break
      }
    }
  })

  return editorBinMesh
}

export function inspectEditorBinMeshState(scene) {
  const editorBinMesh = findEditorBinMesh(scene)
  const material = editorBinMesh?.material
  const primaryMaterial = Array.isArray(material) ? material[0] : material

  let editorBinParentVisible = true
  if (editorBinMesh) {
    let parent = editorBinMesh.parent
    while (parent) {
      if (!parent.visible) {
        editorBinParentVisible = false
        break
      }
      parent = parent.parent
    }
  }

  const geometry = editorBinMesh?.geometry ?? null
  const geometryUsable = isUsableBinGeometry(geometry)

  return {
    editorBinMeshExists: Boolean(editorBinMesh),
    editorBinMeshVisible: Boolean(editorBinMesh?.visible),
    editorBinGeometryUuid: geometryUsable ? geometry.uuid : null,
    editorBinGeometryUsable: geometryUsable,
    editorBinMaterialVisible: primaryMaterial?.visible !== false,
    editorBinParentVisible,
  }
}

/**
 * Classify single/multi-object bin visibility for diagnostics.
 * Visible-bin count 0 is allowed only during the first blank build with no retained geometry.
 */
export function classifyEditorBinPolicyState({
  enabledObjectCount = 0,
  selectedRenderSource = 'none',
  exactResultStatus = 'none',
  exactResultExists = false,
  blankGeometryExists = false,
  retainedGeometryExists = false,
  blankRequestPending = false,
  blankGenerationFailed = false,
  visibleBinCount = 0,
  loadingElapsedMs = 0,
  stuckTimeoutMs = EDITOR_BIN_BLANK_STUCK_MS,
} = {}) {
  if (visibleBinCount > 1) {
    return EditorBinPolicyState.VIOLATION_DUPLICATE_BIN
  }

  if (visibleBinCount === 1) {
    return EditorBinPolicyState.VALID_VISIBLE_BIN
  }

  const withinStuckWindow =
    !Number.isFinite(loadingElapsedMs) || loadingElapsedMs < stuckTimeoutMs

  const expectedInitialLoading =
    enabledObjectCount === 1 &&
    selectedRenderSource === 'single-blank' &&
    exactResultStatus === 'pending' &&
    exactResultExists === false &&
    blankGeometryExists === false &&
    retainedGeometryExists === false &&
    blankRequestPending === true &&
    blankGenerationFailed !== true &&
    withinStuckWindow

  if (expectedInitialLoading) {
    return EditorBinPolicyState.EXPECTED_INITIAL_LOADING
  }

  return EditorBinPolicyState.VIOLATION_MISSING_BIN
}

export function resolveEditorBinTransitionLabel({
  policyState,
  selectedRenderSource,
} = {}) {
  if (policyState === EditorBinPolicyState.EXPECTED_INITIAL_LOADING) {
    return 'expected-initial-loading'
  }
  if (policyState === EditorBinPolicyState.VALID_VISIBLE_BIN) {
    if (selectedRenderSource === 'single-exact') {
      return 'single-exact-visible'
    }
    if (
      selectedRenderSource === 'single-blank' ||
      selectedRenderSource === 'multi-blank'
    ) {
      return 'single-blank-visible'
    }
    return 'valid-visible-bin'
  }
  return policyState ?? 'unknown'
}

export function buildEditorBinPolicyFingerprint({
  policyState,
  violations = [],
  enabledObjectCount,
  selectedRenderSource,
  exactResultStatus,
  exactResultGeometryUuid = null,
  blankGeometryUuid = null,
  editorBinGeometryUuid = null,
  visibleBinCount,
  blankRequestPending = false,
  blankRequestId = null,
  blankCacheKey = null,
} = {}) {
  return [
    policyState,
    violations.join(','),
    enabledObjectCount,
    selectedRenderSource,
    exactResultStatus,
    exactResultGeometryUuid,
    blankGeometryUuid,
    editorBinGeometryUuid,
    visibleBinCount,
    blankRequestPending ? 'pending' : 'idle',
    blankRequestId,
    blankCacheKey,
  ].join('|')
}

export function buildEditorBinRenderPolicyReport({
  enabledObjectCount = 0,
  exactResultGeometry = null,
  blankGeometry = null,
  exactResultStale = false,
  isDragging = false,
  isGenerating = false,
  geometryMode = GeometryMode.INTERACTIVE,
  generationFailed = false,
  scene = null,
} = {}) {
  const exactResultExists = isUsableBinGeometry(exactResultGeometry)
  const blankGeometryExists = isUsableBinGeometry(blankGeometry)
  const isExactOutOfDate = exactResultExists && Boolean(exactResultStale)
  const selectedRenderSource = coerceEditorBinRenderSource({
    enabledObjectCount,
    exactResultGeometry,
  })
  const exactResultStatus = deriveExactResultStatus({
    enabledObjectCount,
    exactResultGeometry,
    isExactOutOfDate,
    isGenerating,
    geometryMode,
    generationFailed,
  })

  return {
    enabledObjectCount,
    selectedRenderSource,
    exactResultStatus,
    exactResultExists,
    exactResultValid: exactResultExists && !isExactOutOfDate,
    exactResultStale: isExactOutOfDate,
    exactResultVisible: selectedRenderSource === 'single-exact',
    exactResultGeometryUuid: exactResultExists ? exactResultGeometry.uuid : null,
    blankGeometryExists,
    blankGeometryUuid: blankGeometryExists ? blankGeometry.uuid : null,
    blankGeometryDisposed: isGeometryDisposed(blankGeometry),
    blankGeometryReady: blankGeometryExists,
    isDragging,
    isGenerating,
    ...inspectEditorBinMeshState(scene),
  }
}

export function classifyBinMeshSource(object) {
  const tagged = object?.userData?.binRenderSource
  if (tagged === 'single-exact') {
    return 'exact-result'
  }
  if (tagged === 'single-blank' || tagged === 'multi-blank') {
    return 'gridfinity-blank'
  }
  if (tagged) {
    return tagged
  }

  if (object?.name === 'boolean-cutout-result') {
    return 'exact-result'
  }
  if (object?.name === 'gridfinity-blank') {
    return 'gridfinity-blank'
  }
  if (
    object?.name === 'instant-cutout-mask-back' ||
    object?.name === 'instant-cutout-mask-front' ||
    object?.name === 'instant-cutout-mask'
  ) {
    return 'instant-preview'
  }

  return 'unknown'
}
