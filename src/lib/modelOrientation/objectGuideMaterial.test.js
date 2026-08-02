import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  createObjectGuideMaterial,
  describeObjectGuideMaterial,
  getObjectGuideMaterial,
} from './objectGuideMaterial.js'

describe('objectGuideMaterial', () => {
  it('uses FrontSide transparent guide overlay settings', () => {
    const material = createObjectGuideMaterial({ selected: true, enabled: true })
    const described = describeObjectGuideMaterial(material)

    assert.equal(material.transparent, true)
    assert.equal(material.depthWrite, false)
    assert.equal(material.depthTest, true)
    assert.equal(material.side, THREE.FrontSide)
    assert.equal(described.side, 'FrontSide')
    assert.equal(described.depthWrite, false)
    assert.equal(described.polygonOffset, false)
  })

  it('caches one material per selected/enabled visual state', () => {
    const selected = getObjectGuideMaterial({ selected: true, enabled: true })
    const unselected = getObjectGuideMaterial({ selected: false, enabled: true })
    const selectedAgain = getObjectGuideMaterial({ selected: true, enabled: true })

    assert.notEqual(selected, unselected)
    assert.equal(selected, selectedAgain)
  })
})
