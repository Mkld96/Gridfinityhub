import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import Module from 'manifold-3d'
import {
  BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
  inspectBlankOnlySubtraction,
  inspectBooleanSubtraction,
  mapBooleanSubtractionNoOpReason,
  serializeSubtractionInspection,
} from './booleanSubtractionInspection.js'
import { resolveSubtractionPhase } from './booleanSubtractionDiagnostics.js'

async function loadManifold() {
  const wasm = await Module()
  wasm.setup()
  return wasm
}

describe('booleanSubtractionInspection', () => {
  it('serializes worker inspection for postMessage', async () => {
    const wasm = await loadManifold()
    const { Manifold } = wasm
    const block = Manifold.cube([100, 100, 50], true)
    const cutter = Manifold.cube([20, 20, 60], true).translate([0, 0, 10])
    const result = block.subtract(cutter)
    const inspection = inspectBooleanSubtraction(block, cutter, result)
    const serialized = serializeSubtractionInspection(inspection, 3)
    const cloned = structuredClone(serialized)

    assert.equal(cloned.requestId, 3)
    assert.ok(cloned.blankVolume > 0)
    assert.ok(cloned.cutterVolume > 0)
    assert.ok(cloned.intersectionVolume > 0)
    assert.ok(cloned.removedVolume > 0)
    assert.equal(cloned.boundsOverlap, true)
    assert.ok(cloned.blankTriangleCount > 0)
    assert.ok(cloned.cutterTriangleCount > 0)
    assert.ok(cloned.resultTriangleCount > 0)

    block.delete()
    cutter.delete()
    result.delete()
  })

  it('reports blank-only subtraction metadata when no cutter is applied', async () => {
    const wasm = await loadManifold()
    const { Manifold } = wasm
    const block = Manifold.cube([80, 40, 30], true)
    const inspection = serializeSubtractionInspection(
      inspectBlankOnlySubtraction(block),
      3,
    )

    assert.equal(inspection.requestId, 3)
    assert.equal(inspection.cutterVolume, 0)
    assert.equal(inspection.intersectionVolume, 0)
    assert.equal(inspection.removedVolume, 0)
    assert.equal(inspection.boundsOverlap, false)
    assert.equal(inspection.cutterTriangleCount, 0)
    assert.equal(inspection.resultTriangleCount, inspection.blankTriangleCount)

    block.delete()
  })

  it('classifies no-op removals by overlap and volume', () => {
    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 0,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'cutter-empty',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'no-bounds-overlap',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: true,
      }),
      'zero-intersection',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 50,
        removedVolume: BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
        boundsOverlap: true,
      }),
      'zero-removed-volume',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 50,
        removedVolume: 120,
        boundsOverlap: true,
      }),
      null,
    )
  })
})

describe('booleanSubtractionDiagnostics', () => {
  it('labels upload-init-complete as initial phase', () => {
    assert.equal(resolveSubtractionPhase('upload-init-complete'), 'initial')
    assert.equal(resolveSubtractionPhase('fingerprint-change'), 'after-move')
  })
})
