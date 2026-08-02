import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { GeometryMode } from './geometryMode.js'
import {
  buildEditorBinPolicyFingerprint,
  buildEditorBinRenderPolicyReport,
  classifyEditorBinPolicyState,
  coerceEditorBinRenderSource,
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

describe('editorBinRenderPolicy', () => {
  it('shows a single exact result for one enabled object when exact geometry exists', () => {
    assert.equal(
      getEditorBinRenderSource({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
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

  it('prefers exact over blank for one object even when stale flags would hide it', () => {
    const report = buildEditorBinRenderPolicyReport({
      enabledObjectCount: 1,
      exactResultGeometry: EXACT,
      blankGeometry: BLANK,
      exactResultStale: true,
      isGenerating: true,
    })

    assert.equal(report.selectedRenderSource, 'single-exact')
    assert.equal(report.exactResultVisible, true)
    assert.equal(report.exactResultStatus, 'stale')
  })

  it('does not mark a missing exact result as stale', () => {
    const report = buildEditorBinRenderPolicyReport({
      enabledObjectCount: 1,
      exactResultGeometry: null,
      blankGeometry: BLANK,
      exactResultStale: true,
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
      }),
      'multi-blank',
    )
  })

  it('retains the last usable geometry while a replacement is loading', () => {
    const retained = resolveActiveBinGeometry({
      selectedRenderSource: 'single-blank',
      exactResultGeometry: null,
      blankGeometry: null,
      retainedGeometry: BLANK,
    })

    assert.equal(retained, BLANK)
    assert.equal(isUsableBinGeometry(retained), true)
  })

  it('keeps resolveEditorBinDisplayGeometry as an alias', () => {
    const retained = resolveEditorBinDisplayGeometry({
      renderSource: 'single-blank',
      exactResultGeometry: null,
      blankGeometry: null,
      retainedGeometry: BLANK,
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

  it('derives exact result status when ready', () => {
    assert.equal(
      deriveExactResultStatus({
        enabledObjectCount: 1,
        exactResultGeometry: EXACT,
        geometryMode: GeometryMode.EXACT_READY,
      }),
      'ready',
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
      visibleBinCount: 0,
      blankRequestPending: true,
      blankRequestId: 3,
      blankCacheKey: 'k',
    })
    assert.equal(a, b)
  })
})
