import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  GeometryMode,
  SINGLE_OBJECT_REGEN_MS,
  MULTI_OBJECT_REGEN_MS,
  getBackgroundExactDebounceMs,
  getEditorStatusLabel,
} from './geometryMode.js'

describe('geometryMode', () => {
  it('uses single-object debounce for one enabled object', () => {
    assert.equal(getBackgroundExactDebounceMs(1), SINGLE_OBJECT_REGEN_MS)
    assert.equal(SINGLE_OBJECT_REGEN_MS, 350)
  })

  it('uses multi-object debounce for two or more enabled objects', () => {
    assert.equal(getBackgroundExactDebounceMs(2), MULTI_OBJECT_REGEN_MS)
    assert.equal(getBackgroundExactDebounceMs(5), MULTI_OBJECT_REGEN_MS)
    assert.equal(MULTI_OBJECT_REGEN_MS, 1800)
  })

  it('returns user-facing editor status labels', () => {
    assert.equal(
      getEditorStatusLabel(GeometryMode.INTERACTIVE, true, 1),
      'Editing',
    )
    assert.equal(
      getEditorStatusLabel(GeometryMode.GENERATING_EXACT, true, 1),
      'Updating accurate model…',
    )
    assert.equal(
      getEditorStatusLabel(GeometryMode.EXACT_READY, false, 1),
      null,
    )
    assert.equal(
      getEditorStatusLabel(GeometryMode.INTERACTIVE, true, 3),
      'Editing with 3 objects',
    )
    assert.equal(
      getEditorStatusLabel(GeometryMode.GENERATING_EXACT, true, 3),
      'Generating exact model…',
    )
  })
})
