import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ENABLE_EXPERIMENTAL_STENCIL_CUTOUT } from './instantCutoutFeatureConfig.js'
import {
  canRenderInstantCutouts,
  isMultiObjectEditor,
  shouldMountInstantCutouts,
  shouldRenderInstantCutoutForObject,
  shouldShowInstantCutouts,
} from './instantCutoutPolicy.js'

describe('instantCutoutPolicy', () => {
  it('identifies multi-object editor mode from enabled object count', () => {
    assert.equal(isMultiObjectEditor(0), false)
    assert.equal(isMultiObjectEditor(1), false)
    assert.equal(isMultiObjectEditor(2), true)
  })

  it('does not mount experimental stencil pass while feature flag is disabled', () => {
    assert.equal(ENABLE_EXPERIMENTAL_STENCIL_CUTOUT, false)
    assert.equal(
      shouldMountInstantCutouts({
        isMultiObjectEditor: true,
        stencilAvailable: true,
      }),
      false,
    )
  })

  it('mounts instant cutouts from multi-object + stencil when experimental flag is enabled', () => {
    if (!ENABLE_EXPERIMENTAL_STENCIL_CUTOUT) {
      return
    }
    assert.equal(
      shouldMountInstantCutouts({
        isMultiObjectEditor: true,
        stencilAvailable: true,
      }),
      true,
    )
    assert.equal(
      shouldMountInstantCutouts({
        isMultiObjectEditor: true,
        stencilAvailable: false,
      }),
      false,
    )
    assert.equal(
      shouldMountInstantCutouts({
        isMultiObjectEditor: false,
        stencilAvailable: true,
      }),
      false,
    )
  })

  it('does not enable instant cutouts for multi-object editing while flag is disabled', () => {
    assert.equal(
      shouldShowInstantCutouts({
        showInstantCutoutsSetting: true,
        enabledObjectCount: 2,
        hasCutoutObjects: true,
        stencilSupported: true,
      }),
      false,
    )
  })

  it('does not enable instant cutouts for single-object editing', () => {
    assert.equal(
      shouldShowInstantCutouts({
        showInstantCutoutsSetting: true,
        enabledObjectCount: 1,
        hasCutoutObjects: true,
        stencilSupported: true,
      }),
      false,
    )
  })

  it('disables instant cutouts when setting or stencil is off', () => {
    assert.equal(
      shouldShowInstantCutouts({
        showInstantCutoutsSetting: false,
        enabledObjectCount: 2,
        hasCutoutObjects: true,
        stencilSupported: true,
      }),
      false,
    )
    assert.equal(
      shouldShowInstantCutouts({
        showInstantCutoutsSetting: true,
        enabledObjectCount: 2,
        hasCutoutObjects: true,
        stencilSupported: false,
      }),
      false,
    )
  })

  it('treats canRenderInstantCutouts as proxy-ready, not as mount gate', () => {
    assert.equal(
      canRenderInstantCutouts({
        isMultiObjectEditor: true,
        stencilAvailable: true,
        closedProxyCount: 0,
      }),
      false,
    )
    assert.equal(
      canRenderInstantCutouts({
        isMultiObjectEditor: true,
        stencilAvailable: true,
        closedProxyCount: 2,
      }),
      ENABLE_EXPERIMENTAL_STENCIL_CUTOUT,
    )
  })

  it('does not render instant cutout masks while experimental flag is disabled', () => {
    assert.equal(
      shouldRenderInstantCutoutForObject({
        isMultiObjectEditor: true,
        showInstantCutouts: true,
        cutoutEnabled: true,
      }),
      false,
    )
  })
})
