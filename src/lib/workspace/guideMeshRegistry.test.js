import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  getRegisteredGuideCount,
  getRegisteredGuideMesh,
  raycastAllGuideMeshes,
  registerGuideMesh,
  unregisterGuideMesh,
} from './guideMeshRegistry.js'

describe('guideMeshRegistry', () => {
  it('raycasts guide geometry even when R3F replaced mesh.raycast', () => {
    const geometry = new THREE.BoxGeometry(10, 10, 10)
    const material = new THREE.MeshBasicMaterial()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(0, 5, 0)
    mesh.updateMatrixWorld(true)

    mesh.raycast = () => {
      throw new Error('filtered raycast must not run in registry')
    }

    registerGuideMesh('object-a', mesh)

    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100)
    camera.position.set(0, 5, 20)
    camera.lookAt(0, 5, 0)
    camera.updateMatrixWorld(true)

    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera({ x: 0, y: 0 }, camera)

    const { hits } = raycastAllGuideMeshes(raycaster)
    unregisterGuideMesh('object-a', mesh)

    assert.equal(hits.length, 1)
    assert.equal(hits[0].objectId, 'object-a')
  })

  it('ignores equivalent re-registration of the same mesh', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    registerGuideMesh('object-a', mesh)
    registerGuideMesh('object-a', mesh)
    assert.equal(getRegisteredGuideCount(), 1)
    assert.equal(getRegisteredGuideMesh('object-a'), mesh)
    unregisterGuideMesh('object-a', mesh)
  })

  it('prevents stale cleanup from removing a newer replacement mesh', () => {
    const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))

    registerGuideMesh('object-a', first)
    registerGuideMesh('object-a', second)
    assert.equal(getRegisteredGuideCount(), 1)
    assert.equal(getRegisteredGuideMesh('object-a'), second)

    assert.equal(unregisterGuideMesh('object-a', first), false)
    assert.equal(getRegisteredGuideMesh('object-a'), second)

    assert.equal(unregisterGuideMesh('object-a', second), true)
    assert.equal(getRegisteredGuideCount(), 0)
  })
})
