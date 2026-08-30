import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { GeometryMode } from './geometryMode.js'
import {
  buildBooleanCutoutGenerationFingerprint,
  hasBlankSettingsGenerationFingerprintChanged,
} from './booleanCutoutGenerationFingerprint.js'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinity/gridfinitySettingsState.js'
import {
  buildEditorBinPolicyFingerprint,
  buildEditorBinRenderPolicyReport,
  classifyEditorBinPolicyState,
  coerceEditorBinRenderSource,
  computeExactResultIsCurrent,
  deriveExactResultStatus,
  EDITOR_BIN_BLANK_STUCK_MS,
  EditorBinPolicyState,
  getEditorBinRenderSource,
  isUsableBinGeometry,
  resolveActiveBinGeometry,
  resolveEditorBinDisplayGeometry,
} from './editorBinRenderPolicy.js'

const BLANK = {
  uuid: 'blank-uuid',
  attributes: { position: { count: 12 } },
}
const EXACT = {
  uuid: 'exact-uuid',
  attributes: { position: { count: 24 } },
}

const sampleObject = {
  id: 'object-a',
  enabled: true,
  viewRevision: 0,
  meshRevision: 0,
  position: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  recessMm: 0,
  clearanceMm: 1.5,
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
}

function fingerprintFor(settings, object = sampleObject) {
  return buildBooleanCutoutGenerationFingerprint({
    cutoutObjects: [object],
    gridfinitySettings: settings,
    devUndersideStyle: null,
    devExteriorFootprintProfile: null,
    devUndersideHeightScale: null,
    devUndersideVerticalDistribution: null,
    devSlopeInsetPerSide: null,
  })
}

function sampleFingerprint(overrides = {}) {
  const {
    cutoutObjects = [sampleObject],
    gridfinitySettings = DEFAULT_GRIDFINITY_SETTINGS,
  } = overrides
  return buildBooleanCutoutGenerationFingerprint({
    cutoutObjects,
    gridfinitySettings,
    devUndersideStyle: null,
    devExteriorFootprintProfile: null,
    devUndersideHeightScale: null,
    devUndersideVerticalDistribution: null,
    devSlopeInsetPerSide: null,
  })
}

describe('editorBinRenderPolicy', () => {
  it('shows a single exact result only when the exact result is current', () => {
    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        exactResultFingerprint: 'fp-a',
        currentCutoutFingerprint: 'fp-a',
      }),
      'single-exact',
    )
  })

  it('always falls back to single blank for one enabled object without exact geometry', () => {
    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: null,
      }),
      'single-blank',
    )
  })

  it('uses retained exact while a stale exact result regenerates', () => {
    const movedObject = {
      ...sampleObject,
      position: { x: 5, y: 0, z: 0 },
    }
    const exactFingerprint = fingerprintFor(DEFAULT_GRIDFINITY_SETTINGS)
    const currentFingerprint = fingerprintFor(DEFAULT_GRIDFINITY_SETTINGS, movedObject)

    const report = buildEditorBinRenderPolicyReport({
      enabledObjectCount: 1,
      exactResultGeometry: EXACT,
      blankGeometry: BLANK,
      exactResultStale: true,
      exactResultFingerprint: exactFingerprint,
      currentCutoutFingerprint: currentFingerprint,
      isGenerating: true,
    })

    assert.equal(report.selectedRenderSource, 'single-retained-exact')
    assert.equal(report.exactResultVisible, true)
    assert.equal(report.exactResultStatus, 'stale')
    assert.equal(report.exactResultValid, false)
    assert.equal(report.exactResultIsCurrent, false)
    assert.equal(report.retainedGeometryExists, true)
    assert.equal(report.retainedFingerprint, exactFingerprint)
    assert.equal(report.currentFingerprint, currentFingerprint)
  })

  it('shows updated blank immediately when only blank settings changed', () => {
    const originalFingerprint = sampleFingerprint()
    const resizedFingerprint = sampleFingerprint({
      gridfinitySettings: {
        ...DEFAULT_GRIDFINITY_SETTINGS,
        gridX: 3,
        gridY: 2,
      },
    })

    assert.equal(
      hasBlankSettingsGenerationFingerprintChanged(
        originalFingerprint,
        resizedFingerprint,
      ),
      true,
    )

    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        blankGeometry: BLANK,
        exactResultFingerprint: originalFingerprint,
        currentCutoutFingerprint: resizedFingerprint,
        exactResultStale: true,
      }),
      'single-blank',
    )
  })

  it('keeps retained exact when only object placement changed', () => {
    const originalFingerprint = sampleFingerprint()
    const movedFingerprint = sampleFingerprint({
      cutoutObjects: [{ ...sampleObject, position: { x: 8, y: 0, z: -4 } }],
    })

    assert.equal(
      hasBlankSettingsGenerationFingerprintChanged(
        originalFingerprint,
        movedFingerprint,
      ),
      false,
    )

    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        blankGeometry: BLANK,
        exactResultFingerprint: originalFingerprint,
        currentCutoutFingerprint: movedFingerprint,
        exactResultStale: true,
      }),
      'single-retained-exact',
    )
  })

  it('shows blank instead of retained exact when cutout is not required', () => {
    const originalFingerprint = sampleFingerprint()
    const movedFingerprint = sampleFingerprint({
      cutoutObjects: [{ ...sampleObject, position: { x: 8, y: 0, z: -4 } }],
    })

    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        blankGeometry: BLANK,
        exactResultFingerprint: originalFingerprint,
        currentCutoutFingerprint: movedFingerprint,
        exactResultStale: true,
        cutoutRequired: false,
      }),
      'single-blank',
    )
  })

  it('does not mark a missing exact result as stale', () => {
    const report = buildEditorBinRenderPolicyReport({
      enabledObjectCount: 1,
      exactResultGeometry: null,
      blankGeometry: BLANK,
      exactResultStale: true,
      exactResultFingerprint: null,
      currentCutoutFingerprint: 'fp-new',
      isGenerating: false,
    })

    assert.equal(report.exactResultExists, false)
    assert.equal(report.exactResultStale, false)
    assert.equal(report.exactResultStatus, 'pending')
    assert.equal(report.selectedRenderSource, 'single-blank')
  })

  it('shows only the multi-object blank when two or more objects are enabled', () => {
    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 2,
        exactResultGeometry: EXACT,
        exactResultIsCurrent: true,
      }),
      'multi-blank',
    )
  })

  it('requires fingerprint match for exactResultIsCurrent', () => {
    assert.equal(
      computeExactResultIsCurrent({
        exactResultGeometry: EXACT,
        exactResultFingerprint: 'fp-a',
        currentCutoutFingerprint: 'fp-b',
      }),
      false,
    )
    assert.equal(
      computeExactResultIsCurrent({
        exactResultGeometry: EXACT,
        exactResultFingerprint: 'fp-a',
        currentCutoutFingerprint: 'fp-a',
      }),
      true,
    )
  })

  it('retains the last usable geometry while a replacement is loading', () => {
    const retained = resolveActiveBinGeometry({
      selectedRenderSource: 'single-blank',
      exactResultGeometry: null,
      blankGeometry: null,
      retainedGeometry: BLANK,
      retainedRenderSource: 'single-blank',
    })

    assert.equal(retained, BLANK)
    assert.equal(isUsableBinGeometry(retained), true)
  })

  it('keeps retained exact geometry visible for the retained render source', () => {
    const retained = resolveActiveBinGeometry({
      selectedRenderSource: 'single-retained-exact',
      exactResultGeometry: EXACT,
      blankGeometry: BLANK,
      retainedGeometry: null,
      retainedRenderSource: null,
    })

    assert.equal(retained, EXACT)
  })

  it('does not reuse retained exact geometry when switching to blank without exact', () => {
    const retained = resolveActiveBinGeometry({
      selectedRenderSource: 'single-blank',
      exactResultGeometry: null,
      blankGeometry: null,
      retainedGeometry: EXACT,
      retainedRenderSource: 'single-exact',
    })

    assert.equal(retained, null)
  })

  it('keeps resolveEditorBinDisplayGeometry as an alias', () => {
    const retained = resolveEditorBinDisplayGeometry({
      renderSource: 'single-blank',
      exactResultGeometry: null,
      blankGeometry: null,
      retainedGeometry: BLANK,
      retainedRenderSource: 'single-blank',
    })

    assert.equal(retained, BLANK)
  })

  it('never returns none for a single enabled object', () => {
    assert.notEqual(
      coerceEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: null,
      }),
      'none',
    )
  })

  it('derives exact result status after upload', () => {
    assert.equal(
      deriveExactResultStatus({
        enabledObjectCount: 1,
        exactResultGeometry: null,
        geometryMode: GeometryMode.INTERACTIVE,
      }),
      'pending',
    )
  })

  it('derives exact result status when current', () => {
    assert.equal(
      deriveExactResultStatus({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        geometryMode: GeometryMode.EXACT_READY,
      }),
      'current',
    )
  })

  it('derives exact result status when generation failed', () => {
    assert.equal(
      deriveExactResultStatus({
        enabledObjectCount: 1,
        exactResultGeometry: null,
        geometryMode: GeometryMode.ERROR,
        generationFailed: true,
      }),
      'failed',
    )
  })

  it('classifies first-load blank pending as expected initial loading', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-blank',
        exactResultStatus: 'pending',
        exactResultExists: false,
        blankGeometryExists: false,
        retainedGeometryExists: false,
        blankRequestPending: true,
        visibleBinCount: 0,
        loadingElapsedMs: 100,
      }),
      EditorBinPolicyState.EXPECTED_INITIAL_LOADING,
    )
  })

  it('does not treat finished blank request with no geometry as expected loading', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-blank',
        exactResultStatus: 'pending',
        exactResultExists: false,
        blankGeometryExists: false,
        retainedGeometryExists: false,
        blankRequestPending: false,
        visibleBinCount: 0,
      }),
      EditorBinPolicyState.VIOLATION_MISSING_BIN,
    )
  })

  it('escalates expected loading past the stuck timeout to a missing-bin violation', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-blank',
        exactResultStatus: 'pending',
        exactResultExists: false,
        blankGeometryExists: false,
        retainedGeometryExists: false,
        blankRequestPending: true,
        visibleBinCount: 0,
        loadingElapsedMs: EDITOR_BIN_BLANK_STUCK_MS,
      }),
      EditorBinPolicyState.VIOLATION_MISSING_BIN,
    )
  })

  it('reports valid visible bin once a blank is shown', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-blank',
        exactResultStatus: 'pending',
        blankGeometryExists: true,
        blankRequestPending: false,
        visibleBinCount: 1,
      }),
      EditorBinPolicyState.VALID_VISIBLE_BIN,
    )
  })

  it('reports valid visible bin while retained exact is shown during regeneration', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-retained-exact',
        exactResultStatus: 'stale',
        exactResultExists: true,
        blankGeometryExists: true,
        retainedGeometryExists: true,
        blankRequestPending: false,
        visibleBinCount: 1,
      }),
      EditorBinPolicyState.VALID_VISIBLE_BIN,
    )
  })

  it('reports duplicate bins as a violation', () => {
    assert.equal(
      classifyEditorBinPolicyState({
        enabledObjectCount: 1,
        selectedRenderSource: 'single-exact',
        exactResultExists: true,
        visibleBinCount: 2,
      }),
      EditorBinPolicyState.VIOLATION_DUPLICATE_BIN,
    )
  })

  it('builds stable fingerprints for diagnostic dedupe', () => {
    const a = buildEditorBinPolicyFingerprint({
      policyState: EditorBinPolicyState.EXPECTED_INITIAL_LOADING,
      violations: [],
      enabledObjectCount: 1,
      selectedRenderSource: 'single-blank',
      exactResultStatus: 'pending',
      exactResultExists: false,
      exactResultValid: false,
      exactResultFingerprint: null,
      currentCutoutFingerprint: 'fp-a',
      visibleBinCount: 0,
      blankRequestPending: true,
      blankRequestId: 3,
      blankCacheKey: 'k',
    })
    const b = buildEditorBinPolicyFingerprint({
      policyState: EditorBinPolicyState.EXPECTED_INITIAL_LOADING,
      violations: [],
      enabledObjectCount: 1,
      selectedRenderSource: 'single-blank',
      exactResultStatus: 'pending',
      exactResultExists: false,
      exactResultValid: false,
      exactResultFingerprint: null,
      currentCutoutFingerprint: 'fp-a',
      visibleBinCount: 0,
      blankRequestPending: true,
      blankRequestId: 3,
      blankCacheKey: 'k',
    })
    assert.equal(a, b)
  })
})
