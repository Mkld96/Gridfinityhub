import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinity/gridfinitySettingsState.js'
import { buildCutoutGenerationFingerprintContext } from '../booleanCutout/booleanCutoutGenerationFingerprint.js'
import { computeIsCutoutStale } from '../../hooks/cutoutRegenerationDerived.js'
import { computeExactResultIsCurrent } from '../booleanCutout/editorBinRenderPolicy.js'
import {
  isAlreadyCenteredHorizontally,
  planCenterModelCommit,
  resolveCenterModelTarget,
} from './centerModelCommit.js'

const sampleObject = {
  id: 'obj-1',
  enabled: true,
  position: { x: 12, y: 0, z: -8 },
  scale: { x: 1, y: 1, z: 1 },
  recessMm: 0,
  clearanceMm: 0,
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
  viewRevision: 0,
  meshRevision: 0,
}

describe('centerModelCommit', () => {
  it('centers the sole enabled object even when unselected', () => {
    const target = resolveCenterModelTarget([sampleObject], null)
    assert.equal(target?.id, 'obj-1')
  })

  it('centers the selected enabled object in multi-object mode', () => {
    const other = {
      ...sampleObject,
      id: 'obj-2',
      position: { x: 1, y: 0, z: 1 },
    }
    const target = resolveCenterModelTarget(
      [sampleObject, other],
      'obj-2',
    )
    assert.equal(target?.id, 'obj-2')
  })

  it('returns null when already centered', () => {
    assert.equal(isAlreadyCenteredHorizontally({ x: 0, y: 0, z: 0 }), true)
    const plan = planCenterModelCommit({
      cutoutObjects: [{ ...sampleObject, position: { x: 0, y: 0, z: 0 } }],
      selectedObjectId: 'obj-1',
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })
    assert.equal(plan, null)
  })

  it('plans one authoritative centered transform and changed fingerprint', () => {
    const plan = planCenterModelCommit({
      cutoutObjects: [sampleObject],
      selectedObjectId: 'obj-1',
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })

    assert.ok(plan)
    assert.equal(plan.objectId, 'obj-1')
    assert.equal(plan.centeredTransform.position[0], 0)
    assert.equal(plan.centeredTransform.position[2], 0)
    assert.equal(plan.fingerprintsDiffer, true)
    assert.equal(plan.nextObjects[0].position.x, 0)
    assert.equal(plan.nextObjects[0].position.z, 0)
  })

  it('plans fingerprints that match regeneration hook normalization', () => {
    const plan = planCenterModelCommit({
      cutoutObjects: [sampleObject],
      selectedObjectId: 'obj-1',
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      devToolsEnabled: false,
      devUndersideStyle: 'detailed',
      devExteriorFootprintProfile: 'rounded',
    })
    const hookFingerprint = buildCutoutGenerationFingerprintContext({
      cutoutObjects: plan.nextObjects,
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      devToolsEnabled: false,
      devUndersideStyle: 'detailed',
      devExteriorFootprintProfile: 'rounded',
    })
    assert.equal(plan.fingerprintAfter, hookFingerprint)
  })

  it('marks exact geometry stale after centering', () => {
    const plan = planCenterModelCommit({
      cutoutObjects: [sampleObject],
      selectedObjectId: 'obj-1',
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })

    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: plan.nextObjects,
        generationFingerprint: plan.fingerprintAfter,
        storedFingerprint: plan.fingerprintBefore,
        hasAuthoritativeGeometry: true,
      }),
      true,
    )

    assert.equal(
      computeExactResultIsCurrent({
        exactResultGeometry: {},
        exactResultFingerprint: plan.fingerprintBefore,
        currentCutoutFingerprint: plan.fingerprintAfter,
        exactResultStale: true,
      }),
      false,
    )
  })
})
