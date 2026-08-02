import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  buildInstantCutoutMaskStateFingerprint,
  createInstantCutoutBinMaterial,
  createInstantCutoutMaskBackMaterial,
  createInstantCutoutMaskFrontMaterial,
  getInstantCutoutConfigSnapshot,
  resetInstantCutoutMaskDiagnosticsForTests,
} from './instantCutoutMaterials.js'

describe('instantCutoutMaterials', () => {
  it('uses supported volume-stencil material settings for mask and blank', () => {
    const maskBack = createInstantCutoutMaskBackMaterial()
    const maskFront = createInstantCutoutMaskFrontMaterial()
    const blank = createInstantCutoutBinMaterial()

    assert.equal(maskBack.colorWrite, false)
    assert.equal(maskBack.depthWrite, false)
    assert.equal(maskBack.transparent, false)
    assert.equal(maskBack.visible, true)
    assert.equal(maskBack.stencilWrite, true)
    assert.equal(maskBack.stencilFunc, THREE.AlwaysStencilFunc)
    assert.equal(maskBack.stencilZFail, THREE.IncrementWrapStencilOp)
    assert.equal(maskBack.stencilZPass, THREE.KeepStencilOp)
    assert.equal(maskBack.side, THREE.BackSide)

    assert.equal(maskFront.stencilZFail, THREE.DecrementWrapStencilOp)
    assert.equal(maskFront.stencilZPass, THREE.KeepStencilOp)
    assert.equal(maskFront.side, THREE.FrontSide)

    assert.equal(blank.colorWrite, true)
    assert.equal(blank.depthWrite, false)
    assert.equal(blank.depthFunc, THREE.EqualDepth)
    assert.equal(blank.stencilWrite, true)
    assert.equal(blank.stencilFunc, THREE.EqualStencilFunc)
    assert.equal(blank.stencilRef, 0)
  })

  it('reports stencil-aware multi-object blank material from the scene', () => {
    resetInstantCutoutMaskDiagnosticsForTests()
    const scene = new THREE.Scene()
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      createInstantCutoutMaskBackMaterial(),
    )
    mask.name = 'instant-cutout-mask-back'
    scene.add(mask)

    const blank = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      createInstantCutoutBinMaterial(),
    )
    blank.name = 'gridfinity-blank'
    scene.add(blank)

    const snapshot = getInstantCutoutConfigSnapshot({
      scene,
      enabledObjectCount: 2,
    })

    assert.equal(snapshot.maskCount, 1)
    assert.equal(snapshot.multiBlankUsesStencilMaterial, true)
  })

  it('builds stable mask-state fingerprints', () => {
    const snapshot = {
      enabledObjectCount: 2,
      maskCount: 2,
      maskGeometryUuids: ['a', 'b'],
      maskWorldPositions: [
        [1, 2, 3],
        [4, 5, 6],
      ],
      blankMaterialUuid: 'blank-material',
      blankMaterialStencilWrite: true,
      blankMaterialStencilFunc: THREE.EqualStencilFunc,
      visibleBinCount: 1,
      stencilAvailable: true,
      closedProxyCount: 2,
    }

    assert.equal(
      buildInstantCutoutMaskStateFingerprint(snapshot),
      buildInstantCutoutMaskStateFingerprint(snapshot),
    )
  })
})
