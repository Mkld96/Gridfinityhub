import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildCutoutGenerationFingerprintContext } from '../../booleanCutout/booleanCutoutGenerationFingerprint.js'
import { buildGridfinityBlankJobInput } from '../../booleanCutout/buildGridfinityBlankJobInput.js'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinitySettingsState.js'
import { resolveBlankDevOptions } from './resolveBlankDevOptions.js'

const sampleObject = {
  id: 'obj-a',
  enabled: true,
  recessMm: 8,
  clearanceMm: 1.5,
  position: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
  viewRevision: 0,
  meshRevision: 0,
}

describe('resolveBlankDevOptions', () => {
  it('resolves production defaults when dev tools are disabled', () => {
    const resolved = resolveBlankDevOptions({ devToolsEnabled: false })
    assert.equal(resolved.undersideStyle, 'detailed')
    assert.equal(resolved.exteriorFootprintProfile, 'rounded-rectangle')
    assert.equal(resolved.undersideHeightScale, 0.6)
  })

  it('matches the blank cache key and generation fingerprint', () => {
    const gridfinitySettings = {
      ...DEFAULT_GRIDFINITY_SETTINGS,
      gridX: 2,
      gridY: 1,
      previewWallHeightMm: 20,
    }
    const blankInput = buildGridfinityBlankJobInput({
      gridfinitySettings,
      devToolsEnabled: false,
    })
    const fingerprint = buildCutoutGenerationFingerprintContext({
      cutoutObjects: [sampleObject],
      gridfinitySettings,
      devToolsEnabled: false,
    })
    const fingerprintData = JSON.parse(fingerprint)

    assert.equal(
      fingerprintData.undersideStyle,
      'detailed',
    )
    assert.equal(
      fingerprintData.exteriorFootprintProfile,
      blankInput.block.exteriorFootprintProfile,
    )
    assert.match(blankInput.cacheKey, /"undersideStyle":"detailed"/)
  })
})
