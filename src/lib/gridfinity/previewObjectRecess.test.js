import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  getPreviewObjectRecessLimits,
  clampPreviewObjectRecessMm,
  PREVIEW_FLOOR_CLEARANCE_MARGIN_MM,
} from './previewObjectRecess.js'

describe('previewObjectRecess limits', () => {
  it('allows recess beyond object height when the bin cavity is deeper', () => {
    const binFloorY = 7
    const limits = getPreviewObjectRecessLimits({
      objectHeightMm: 30,
      binTopY: binFloorY + 100,
      binFloorY,
    })

    assert.ok(limits.maxMm > 30)
    assert.ok(limits.maxMm <= 100)
  })

  it('allows upward travel through negative recess for protrusion above the rim', () => {
    const limits = getPreviewObjectRecessLimits({
      objectHeightMm: 40,
      binTopY: 50,
      binFloorY: 7,
    })

    assert.ok(limits.minMm < 0)
    assert.ok(Math.abs(limits.minMm) > 0)
  })

  it('keeps floor safety as the downward bound', () => {
    const limits = getPreviewObjectRecessLimits({
      objectHeightMm: 80,
      binTopY: 30,
      binFloorY: 7,
    })

    assert.equal(
      limits.maxMm,
      Math.max(
        0,
        30 - 7 - PREVIEW_FLOOR_CLEARANCE_MARGIN_MM,
      ),
    )
  })

  it('clamps values inside the derived recess range', () => {
    const options = {
      objectHeightMm: 25,
      binTopY: 80,
      binFloorY: 7,
    }
    const limits = getPreviewObjectRecessLimits(options)

    assert.equal(clampPreviewObjectRecessMm(limits.minMm - 10, options), limits.minMm)
    assert.equal(clampPreviewObjectRecessMm(limits.maxMm + 10, options), limits.maxMm)
  })

  it('expands vertical range for a short object in a tall bin', () => {
    const shortInTall = getPreviewObjectRecessLimits({
      objectHeightMm: 20,
      binTopY: 7 + 120,
      binFloorY: 7,
    })
    const oldStyleMax = Math.min(
      20,
      120 - PREVIEW_FLOOR_CLEARANCE_MARGIN_MM,
    )

    assert.ok(shortInTall.maxMm > oldStyleMax)
    assert.ok(shortInTall.maxMm - shortInTall.minMm > oldStyleMax)
  })
})
