import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  configureBlankMeshForVolumePass,
  configureCutterStencilMeshLayers,
  countAutomaticBinRenders,
  countAutomaticMaskRenders,
  countVisibleCavityMeshes,
  INSTANT_CUTOUT_LAYERS,
  restoreObjectToNormalLayer,
} from './instantCutoutVolumePass.js'

describe('instantCutoutVolumePass', () => {
  it('routes blank and cutter meshes off the normal automatic layer', () => {
    const blank = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    blank.name = 'gridfinity-blank'
    const mask = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    mask.name = 'instant-cutout-mask-back'

    configureBlankMeshForVolumePass(blank)
    configureCutterStencilMeshLayers(mask)

    assert.equal(blank.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL), false)
    assert.equal(blank.layers.isEnabled(INSTANT_CUTOUT_LAYERS.BIN_DEPTH), true)
    assert.equal(blank.layers.isEnabled(INSTANT_CUTOUT_LAYERS.BIN_COLOR), true)
    assert.equal(mask.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL), false)
    assert.equal(mask.layers.isEnabled(INSTANT_CUTOUT_LAYERS.CUTTER_STENCIL), true)

    restoreObjectToNormalLayer(blank)
    restoreObjectToNormalLayer(mask)
    assert.equal(blank.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL), true)
    assert.equal(mask.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL), true)
  })

  it('reports zero cavity and automatic mask renders when layers are isolated', () => {
    const scene = new THREE.Scene()
    const blank = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2))
    blank.name = 'gridfinity-blank'
    configureBlankMeshForVolumePass(blank)
    scene.add(blank)

    const mask = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    mask.name = 'instant-cutout-mask-front'
    configureCutterStencilMeshLayers(mask)
    scene.add(mask)

    assert.equal(countVisibleCavityMeshes(scene), 0)
    assert.equal(countAutomaticBinRenders(scene), 0)
    assert.equal(countAutomaticMaskRenders(scene), 0)
  })
})
