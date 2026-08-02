import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { applyWorkspaceSelection } from './workspaceSelection.js'

const objects = [
  { id: 'a', name: 'A', enabled: true, visible: true },
  { id: 'b', name: 'B', enabled: true, visible: true },
  { id: 'c', name: 'C', enabled: true, visible: true },
]

describe('applyWorkspaceSelection', () => {
  it('selects a single object for a normal click', () => {
    const next = applyWorkspaceSelection({
      objectId: 'b',
      toggle: false,
      cutoutObjects: objects,
      selectedObjectId: 'a',
      selectedObjectIds: ['a'],
    })

    assert.deepEqual(next, {
      selectedObjectId: 'b',
      selectedObjectIds: ['b'],
      primaryObject: objects[1],
    })
  })

  it('toggles multi-selection and keeps a remaining primary', () => {
    const next = applyWorkspaceSelection({
      objectId: 'b',
      toggle: true,
      cutoutObjects: objects,
      selectedObjectId: 'b',
      selectedObjectIds: ['a', 'b'],
    })

    assert.deepEqual(next.selectedObjectIds, ['a'])
    assert.equal(next.selectedObjectId, 'a')
  })

  it('returns null for unknown object ids', () => {
    const next = applyWorkspaceSelection({
      objectId: 'missing',
      toggle: false,
      cutoutObjects: objects,
      selectedObjectId: null,
      selectedObjectIds: [],
    })
    assert.equal(next, null)
  })
})
