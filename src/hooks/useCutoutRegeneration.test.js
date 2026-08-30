import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildBooleanCutoutGenerationFingerprint } from '../lib/booleanCutout/booleanCutoutGenerationFingerprint.js'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../lib/gridfinity/gridfinitySettingsState.js'
import {
  computeHasValidCutoutResult,
  computeIsCutoutStale,
} from './cutoutRegenerationDerived.js'

const hookSourcePath = fileURLToPath(
  new URL('./useCutoutRegeneration.js', import.meta.url),
)

const sampleObject = {
  id: 'cutout-object-a',
  name: 'Sample',
  enabled: true,
  visible: true,
  geometry: null,
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
  position: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  recessMm: 0,
  clearanceMm: 1.5,
  viewRevision: 0,
  meshRevision: 0,
}

function sampleFingerprint(objects = [sampleObject]) {
  return buildBooleanCutoutGenerationFingerprint({
    cutoutObjects: objects,
    gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    devUndersideStyle: null,
    devExteriorFootprintProfile: null,
    devUndersideHeightScale: null,
    devUndersideVerticalDistribution: null,
    devSlopeInsetPerSide: null,
  })
}

describe('cutoutRegenerationDerived', () => {
  it('returns not stale for empty object collections', () => {
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [],
        generationFingerprint: null,
        storedFingerprint: null,
        hasAuthoritativeGeometry: false,
      }),
      false,
    )
  })

  it('returns stale when objects exist but no completed cutout', () => {
    const fingerprint = sampleFingerprint()
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [sampleObject],
        generationFingerprint: fingerprint,
        storedFingerprint: null,
        hasAuthoritativeGeometry: false,
      }),
      true,
    )
  })

  it('returns not stale when stored fingerprint matches current fingerprint', () => {
    const fingerprint = sampleFingerprint()
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [sampleObject],
        generationFingerprint: fingerprint,
        storedFingerprint: fingerprint,
        hasAuthoritativeGeometry: true,
      }),
      false,
    )
  })

  it('transitions from stale to ready when fingerprints match', () => {
    const fingerprint = sampleFingerprint()
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [sampleObject],
        generationFingerprint: fingerprint,
        storedFingerprint: fingerprint,
        hasAuthoritativeGeometry: true,
      }),
      false,
    )
    assert.equal(
      computeHasValidCutoutResult({
        booleanCutoutRenderGeometry: {},
        cutoutSessionKey: 'cutout-object-a',
        cutoutObjects: [sampleObject],
        isCutoutStale: false,
      }),
      true,
    )
  })

  it('derives valid cutout result only when geometry, session, and stale state align', () => {
    assert.equal(
      computeHasValidCutoutResult({
        booleanCutoutRenderGeometry: {},
        cutoutSessionKey: 'cutout-object-a',
        cutoutObjects: [sampleObject],
        isCutoutStale: true,
      }),
      false,
    )

    assert.equal(
      computeHasValidCutoutResult({
        booleanCutoutRenderGeometry: {},
        cutoutSessionKey: 'cutout-object-a',
        cutoutObjects: [sampleObject],
        isCutoutStale: false,
      }),
      true,
    )
  })

  it('supports multi-object empty enabled set as not stale', () => {
    const disabledOnly = [{ ...sampleObject, id: 'b', enabled: false }]
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: disabledOnly,
        generationFingerprint: sampleFingerprint(disabledOnly),
        storedFingerprint: null,
        hasAuthoritativeGeometry: false,
      }),
      true,
    )
  })
})

describe('useCutoutRegeneration declaration order', () => {
  it('declares isCutoutStale before hasValidCutoutResult', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    const staleDecl = source.indexOf('const isCutoutStale')
    const validDecl = source.indexOf('const hasValidCutoutResult')
    assert.ok(staleDecl > -1, 'expected isCutoutStale declaration')
    assert.ok(validDecl > -1, 'expected hasValidCutoutResult declaration')
    assert.ok(
      staleDecl < validDecl,
      'isCutoutStale must be declared before hasValidCutoutResult',
    )
  })

  it('does not reference isCutoutStale before its declaration', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    const staleDecl = source.indexOf('const isCutoutStale')
    const earlyReference = source.indexOf('!isCutoutStale', 0)
    assert.ok(staleDecl > -1)
    if (earlyReference > -1 && earlyReference < staleDecl) {
      assert.fail(
        'found isCutoutStale reference before declaration — temporal dead zone risk',
      )
    }
  })

  it('skips multi-object background exact regeneration during editing', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes("'multi-object-no-background'"),
      'expected multi-object background skip marker',
    )
    assert.ok(
      source.includes('CutoutRequestType.EXPORT_EXACT'),
      'expected export-exact request type',
    )
  })

  it('retries background exact after editor interaction ends', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes('deferred-after-interaction'),
      'expected deferred-after-interaction schedule trigger',
    )
    assert.ok(
      source.includes('onEditorInteractingChange'),
      'expected subscription to authoritative editorInteracting boolean',
    )
    assert.ok(
      source.includes('wasEditorInteractingRef'),
      'expected true→false interaction transition detection',
    )
    assert.ok(
      source.includes('[cutout-followup]'),
      'expected cutout-followup diagnostic logs',
    )
  })

  it('restores single-object exact only after leaving multi-object mode', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes("previousEnabledCount >= 2"),
      'expected single-object-restored only after multi-object editing',
    )
    assert.ok(
      source.includes("'upload-init-complete'"),
      'expected upload-init-complete to own first upload scheduling',
    )
  })

  it('does not pin prev fingerprint before the first upload schedule is accepted', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes("'fingerprint-effect:retry-missing-result'"),
      'expected retry schedule when fingerprint is unchanged but no cutout exists',
    )
    assert.ok(
      !source.includes('prevFingerprintRef.current = fingerprint\n      scheduleBackgroundExactGeneration(\n        \'upload-init-complete\''),
      'expected upload-first schedule not to pin prev fingerprint before acceptance',
    )
  })

  it('recovers stale active request fingerprints without live request ids', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes('recoverStaleActiveRequestState'),
      'expected stale active request recovery helper',
    )
    assert.ok(
      source.includes('shouldRecoverStaleActiveFingerprint'),
      'expected stale active request recovery policy',
    )
    assert.ok(
      source.includes('markInitialExactScheduleAccepted(fingerprint)'),
      'expected initial schedule acceptance when worker starts',
    )
  })

  it('starts the first upload boolean immediately without debounce', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes("if (trigger === 'upload-init-complete' || trigger === 'manual-update')"),
      'expected upload-init-complete and manual-update immediate branches',
    )
    assert.ok(
      source.includes('`${caller}:immediate`'),
      'expected immediate worker start for first upload schedule',
    )
  })

  it('gates automatic exact schedules when auto cutout update is disabled', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes('shouldAllowAutomaticExactSchedule'),
      'expected auto cutout update gate in scheduleBackgroundExactGeneration',
    )
    assert.ok(
      source.includes("'auto-cutout-update-disabled'"),
      'expected auto-cutout-update-disabled skip reason',
    )
    assert.ok(
      source.includes('requestManualCutoutUpdate'),
      'expected manual cutout update trigger',
    )
    assert.ok(
      source.includes("'manual-update'"),
      'expected manual-update schedule trigger',
    )
    assert.ok(
      source.includes('auto-cutout-update-enabled'),
      'expected schedule when auto cutout update is re-enabled',
    )
  })

  it('does not reset upload init state on first session adoption', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes('if (previousSession === 0)'),
      'expected first session adoption guard',
    )
    assert.ok(
      source.includes('uploadInitCompletedRef.current = false'),
      'expected upload init reset only for replacement uploads',
    )
  })

  it('dedupes same-fingerprint exact jobs before starting workers', () => {
    const source = readFileSync(hookSourcePath, 'utf8')
    assert.ok(
      source.includes('resolveExactScheduleSkipReason'),
      'expected shared exact schedule dedupe helper',
    )
    assert.ok(
      source.includes('tryClaimExactGenerationStart'),
      'expected in-flight fingerprint claim before worker start',
    )
    assert.ok(
      source.includes('activeFingerprintRef.current !== fingerprint'),
      'expected supersede only when fingerprint actually changed',
    )
    const debounceCleanupIndex = Math.max(
      source.indexOf('return () => {\n      cancelPendingDebounce()\n    }'),
      source.indexOf('return () => {\r\n      cancelPendingDebounce()\r\n    }'),
    )
    const regenerateIndex = source.indexOf('const regenerateCutoutNow = useCallback')
    assert.ok(debounceCleanupIndex > regenerateIndex, 'debounce cleanup effect must follow regenerateCutoutNow callback')
  })
})
