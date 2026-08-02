import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  isTransformDragging,
  setTransformDragging,
} from './editorInteraction.js'
import { setGizmoPointerActive } from './transformControlsRegistry.js'
import {
  getTransformInteractionSnapshot,
  resetTransformInteraction,
} from './transformInteraction.js'

describe('transformInteraction', () => {
  it('clears stuck drag and gizmo pointer flags', () => {
    const fakeControls = { enabled: false }

    setTransformDragging(true)
    setGizmoPointerActive(true)
    resetTransformInteraction({
      controls: fakeControls,
      reason: 'test',
    })

    assert.equal(isTransformDragging(), false)
    assert.equal(getTransformInteractionSnapshot().gizmoPointerActive, false)
    assert.equal(fakeControls.enabled, true)
  })

  it('UploadedModel listener effect does not depend on binPlacement', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../../components/Workspace/UploadedModel.jsx', import.meta.url)),
      'utf8',
    )
    const listenerEffect = source.slice(
      source.indexOf('transform-controls-listener-cleanup'),
      source.indexOf('const showVerticalAxis'),
    )
    assert.ok(
      !listenerEffect.includes('binPlacement,'),
      'listener effect must not re-subscribe on binPlacement changes',
    )
    assert.ok(
      listenerEffect.includes('[shouldShowGizmo, modelId]'),
      'listener effect should only depend on gizmo visibility and model id',
    )
  })
})
