import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  CutoutRequestType,
  isManualExactScheduleTrigger,
  resolveEditorSceneVisibility,
  resolveExactScheduleSkipReason,
  shouldAllowAutomaticExactSchedule,
  shouldRunBackgroundExactGeneration,
  shouldShowEditorBlank,
  shouldShowExactCutoutMesh,
} from './cutoutRegenerationPolicy.js'

describe('cutoutRegenerationPolicy', () => {
  it('runs background exact only for a single enabled object', () => {
    assert.equal(shouldRunBackgroundExactGeneration(0, true), false)
    assert.equal(shouldRunBackgroundExactGeneration(1, true), true)
    assert.equal(shouldRunBackgroundExactGeneration(2, true), false)
    assert.equal(shouldRunBackgroundExactGeneration(3, true), false)
    assert.equal(shouldRunBackgroundExactGeneration(1, false), false)
  })

  it('shows exact cutout mesh only for single-object geometry display', () => {
    assert.equal(
      shouldShowExactCutoutMesh({
        enabledObjectCount: 1,
        hasExactCutoutGeometry: true,
        exportInFlight: false,
      }),
      true,
    )
    assert.equal(
      shouldShowExactCutoutMesh({
        enabledObjectCount: 2,
        hasExactCutoutGeometry: true,
        exportInFlight: false,
      }),
      false,
    )
    assert.equal(
      shouldShowExactCutoutMesh({
        enabledObjectCount: 1,
        hasExactCutoutGeometry: false,
        exportInFlight: false,
      }),
      false,
    )
  })

  it('shows editor blank whenever cutout objects exist', () => {
    assert.equal(shouldShowEditorBlank(false), false)
    assert.equal(shouldShowEditorBlank(true), true)
  })

  it('defines explicit worker request types', () => {
    assert.equal(CutoutRequestType.SINGLE_BACKGROUND, 'single-background')
    assert.equal(CutoutRequestType.EXPORT_EXACT, 'export-exact')
  })

  it('keeps exact cutout visible during transform drag', () => {
    const dragging = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 1,
      hasExactCutoutGeometry: true,
      exportInFlight: false,
    })
    assert.equal(dragging.showEditorBlank, false)
    assert.equal(dragging.showExactCutout, true)
  })

  it('hides exact cutout when no subtraction is required', () => {
    const outside = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 1,
      hasExactCutoutGeometry: true,
      exportInFlight: false,
      isExactAuthoritative: true,
      cutoutRequired: false,
    })
    assert.equal(outside.showEditorBlank, true)
    assert.equal(outside.showExactCutout, false)
  })

  it('hides stale exact cutout for single object', () => {
    const stale = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 1,
      hasExactCutoutGeometry: true,
      exportInFlight: false,
      isExactAuthoritative: false,
    })
    assert.equal(stale.showEditorBlank, true)
    assert.equal(stale.showExactCutout, false)
  })

  it('shows editor blank only for multi-object editing', () => {
    const multi = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 3,
      hasExactCutoutGeometry: true,
      exportInFlight: false,
    })
    assert.equal(multi.showEditorBlank, true)
    assert.equal(multi.showExactCutout, false)
  })

  it('shows exact cutout only for ready single-object display', () => {
    const ready = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 1,
      hasExactCutoutGeometry: true,
      exportInFlight: false,
    })
    assert.equal(ready.showEditorBlank, false)
    assert.equal(ready.showExactCutout, true)
  })

  it('shows editor blank before first exact geometry exists', () => {
    const pending = resolveEditorSceneVisibility({
      hasCutoutObjects: true,
      enabledObjectCount: 1,
      hasExactCutoutGeometry: false,
      exportInFlight: false,
    })
    assert.equal(pending.showEditorBlank, true)
    assert.equal(pending.showExactCutout, false)
  })

  it('allows manual update schedules when auto cutout update is disabled', () => {
    assert.equal(
      shouldAllowAutomaticExactSchedule(false, 'fingerprint-change'),
      false,
    )
    assert.equal(
      shouldAllowAutomaticExactSchedule(false, 'upload-init-complete'),
      false,
    )
    assert.equal(
      shouldAllowAutomaticExactSchedule(false, 'manual-update'),
      true,
    )
    assert.equal(
      shouldAllowAutomaticExactSchedule(true, 'fingerprint-change'),
      true,
    )
    assert.equal(isManualExactScheduleTrigger('manual-update'), true)
    assert.equal(isManualExactScheduleTrigger('fingerprint-change'), false)
  })

  it('dedupes exact schedules for same fingerprint across all triggers', () => {
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'fingerprint-change',
        enabledObjectCount: 1,
        cutoutRequired: false,
      }),
      'no-cutout-required',
    )
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'export-immediate',
        enabledObjectCount: 1,
        cutoutRequired: false,
      }),
      null,
    )
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'upload-init-complete',
        enabledObjectCount: 1,
        storedFingerprint: 'fp-a',
        hasAuthoritativeGeometry: true,
      }),
      'already-authoritative',
    )
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'fingerprint-change',
        enabledObjectCount: 1,
        activeRequestId: 1,
        activeFingerprint: 'fp-a',
      }),
      'already-active-same-fingerprint',
    )
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'single-object-restored',
        enabledObjectCount: 1,
        pendingFingerprint: 'fp-a',
      }),
      'already-scheduled-same-fingerprint',
    )
    assert.equal(
      resolveExactScheduleSkipReason({
        fingerprint: 'fp-a',
        trigger: 'upload-init-complete',
        enabledObjectCount: 1,
        isInitializingUpload: true,
      }),
      'initializing-upload',
    )
  })
})
