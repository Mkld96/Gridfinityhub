import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  applyAutoGridSize,
  areGridfinitySuggestionFieldsEqual,
  DEFAULT_GRIDFINITY_SETTINGS,
  isEffectiveAutoGridSizeEnabled,
  preserveManualGridDimensions,
} from '../gridfinity/gridfinitySettingsState.js'
import {
  buildPlacementValidationKey,
  collectPlacementWarnings,
} from '../cutoutObjects/placementValidation.js'

const baseObject = {
  id: 'object-a',
  name: 'rounded cylenders',
  enabled: true,
  visible: true,
  geometry: { attributes: { position: { count: 8 } } },
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
  position: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  recessMm: 0,
  clearanceMm: 0,
  viewRevision: 0,
  meshRevision: 0,
}

const binPreview = {
  baseHeightMm: 7,
  wallHeightMm: 20,
  widthMm: 84,
  depthMm: 84,
  objectRecessMm: 0,
}

describe('collectPlacementWarnings', () => {
  it('never emits above-bin-height warnings', () => {
    const warnings = collectPlacementWarnings([], binPreview, 2, 2)
    assert.equal(
      warnings.some((warning) =>
        String(warning.message).includes('above the bin height'),
      ),
      false,
    )
    assert.equal(
      warnings.some((warning) => warning.type === 'above-bin-height'),
      false,
    )
  })

  it('uses stable warning ids instead of message text', () => {
    const warnings = collectPlacementWarnings(
      [{ ...baseObject, enabled: false }],
      binPreview,
      2,
      2,
    )
    assert.equal(warnings.length, 1)
    assert.equal(warnings[0].id, 'no-enabled-objects')
    assert.match(warnings[0].id, /^[a-z0-9:-]+$/)
  })

  it('warns once when no objects are enabled for cutout', () => {
    const warnings = collectPlacementWarnings(
      [{ ...baseObject, enabled: false }],
      binPreview,
      2,
      2,
    )
    assert.equal(warnings.length, 1)
    assert.equal(warnings[0].id, 'no-enabled-objects')
  })
})

describe('buildPlacementValidationKey', () => {
  it('changes when object placement changes', () => {
    const before = buildPlacementValidationKey([baseObject], 2, 2)
    const after = buildPlacementValidationKey(
      [{ ...baseObject, position: { x: 5, y: 0, z: 0 } }],
      2,
      2,
    )
    assert.notEqual(before, after)
  })
})

describe('grid auto-size policy helpers', () => {
  it('keeps selected grid values when auto sizing is disabled', () => {
    const settings = {
      ...DEFAULT_GRIDFINITY_SETTINGS,
      gridX: 3,
      gridY: 2,
      suggestedGridX: 4,
      suggestedGridY: 4,
    }
    const next = applyAutoGridSize(settings, false)
    assert.equal(next.gridX, 3)
    assert.equal(next.gridY, 2)
  })

  it('applies suggested grid values only when auto sizing is enabled', () => {
    const settings = {
      ...DEFAULT_GRIDFINITY_SETTINGS,
      gridX: 3,
      gridY: 2,
      suggestedGridX: 4,
      suggestedGridY: 5,
    }
    const next = applyAutoGridSize(settings, true)
    assert.equal(next.gridX, 4)
    assert.equal(next.gridY, 5)
  })

  it('disables effective auto sizing for multiple enabled objects', () => {
    assert.equal(isEffectiveAutoGridSizeEnabled(true, 1), true)
    assert.equal(isEffectiveAutoGridSizeEnabled(true, 2), false)
    assert.equal(isEffectiveAutoGridSizeEnabled(false, 1), false)
  })

  it('preserves manual grid and bin height while refreshing suggestions', () => {
    const previous = {
      ...DEFAULT_GRIDFINITY_SETTINGS,
      gridX: 2,
      gridY: 2,
      previewWallHeightMm: 18,
      suggestedGridX: 2,
      suggestedGridY: 2,
    }
    const merged = {
      ...previous,
      gridX: 4,
      gridY: 5,
      previewWallHeightMm: 30,
      suggestedGridX: 4,
      suggestedGridY: 5,
    }
    const next = preserveManualGridDimensions(previous, merged)
    assert.equal(next.gridX, 2)
    assert.equal(next.gridY, 2)
    assert.equal(next.previewWallHeightMm, 18)
    assert.equal(next.suggestedGridX, 4)
    assert.equal(next.suggestedGridY, 5)
  })

  it('avoids redundant settings updates when suggestions are unchanged', () => {
    const previous = {
      ...DEFAULT_GRIDFINITY_SETTINGS,
      suggestedGridX: 2,
      suggestedGridY: 2,
    }
    const next = { ...previous }
    assert.equal(areGridfinitySuggestionFieldsEqual(previous, next), true)
  })
})
