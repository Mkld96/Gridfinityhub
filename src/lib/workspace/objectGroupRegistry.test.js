import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Object3D } from 'three'
import {
  getRegisteredObjectGroupCount,
  registerObjectGroup,
  unregisterObjectGroup,
} from './objectGroupRegistry.js'

describe('objectGroupRegistry', () => {
  it('ignores equivalent re-registration of the same group', () => {
    const group = new Object3D()
    registerObjectGroup('object-a', group)
    registerObjectGroup('object-a', group)
    assert.equal(getRegisteredObjectGroupCount(), 1)
    unregisterObjectGroup('object-a', group)
  })

  it('prevents stale cleanup from removing a newer replacement group', () => {
    const first = new Object3D()
    const second = new Object3D()

    registerObjectGroup('object-a', first)
    registerObjectGroup('object-a', second)
    assert.equal(unregisterObjectGroup('object-a', first), false)
    assert.equal(getRegisteredObjectGroupCount(), 1)
    assert.equal(unregisterObjectGroup('object-a', second), true)
    assert.equal(getRegisteredObjectGroupCount(), 0)
  })
})
