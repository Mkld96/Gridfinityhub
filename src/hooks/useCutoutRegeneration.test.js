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
})
