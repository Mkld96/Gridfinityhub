import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  MULTI_MODEL_STATUS_TOOLTIP,
  resolveTopBarStatus,
} from './resolveTopBarStatus.js'

describe('resolveTopBarStatus', () => {
  it('returns null when there is no status and the project is clean', () => {
    assert.equal(resolveTopBarStatus({ projectDirty: false }), null)
  })

  it('shows unsaved changes when the project is dirty and there is no transient status', () => {
    assert.deepEqual(resolveTopBarStatus({ projectDirty: true }), {
      kind: 'message',
      message: 'Unsaved changes',
      tone: 'muted',
      ariaLive: 'polite',
      role: 'status',
    })
  })

  it('prefers transient success over unsaved changes', () => {
    assert.deepEqual(
      resolveTopBarStatus({
        statusMessage: 'Project saved',
        statusTone: 'success',
        projectDirty: true,
      }),
      {
        kind: 'message',
        message: 'Project saved',
        tone: 'success',
        ariaLive: 'polite',
        role: 'status',
      },
    )
  })

  it('prefers errors over success and unsaved changes', () => {
    assert.deepEqual(
      resolveTopBarStatus({
        statusMessage: 'Could not open project.',
        statusTone: 'error',
        projectDirty: true,
      }),
      {
        kind: 'message',
        message: 'Could not open project.',
        tone: 'error',
        ariaLive: 'assertive',
        role: 'alert',
      },
    )
  })

  it('does not duplicate unsaved changes when a success message is active', () => {
    const resolved = resolveTopBarStatus({
      statusMessage: 'Project opened',
      statusTone: 'success',
      projectDirty: true,
    })
    assert.equal(resolved.message, 'Project opened')
    assert.notEqual(resolved.message, 'Unsaved changes')
  })

  it('shows multi-model editing when two or more objects are enabled', () => {
    assert.deepEqual(
      resolveTopBarStatus({
        projectDirty: false,
        multiModelEditing: true,
      }),
      {
        kind: 'multi-model',
        primary: 'Multi-model editing',
        secondary: 'Exact cutouts will be generated during export',
        tone: 'info',
        ariaLive: 'polite',
        role: 'status',
        tooltip: MULTI_MODEL_STATUS_TOOLTIP,
      },
    )
  })

  it('prefers transient success over multi-model editing', () => {
    const resolved = resolveTopBarStatus({
      statusMessage: 'Export complete',
      statusTone: 'success',
      multiModelEditing: true,
    })
    assert.equal(resolved.kind, 'message')
    assert.equal(resolved.message, 'Export complete')
  })

  it('prefers multi-model editing over unsaved changes', () => {
    const resolved = resolveTopBarStatus({
      projectDirty: true,
      multiModelEditing: true,
    })
    assert.equal(resolved.kind, 'multi-model')
    assert.equal(resolved.primary, 'Multi-model editing')
  })

  it('hides multi-model editing when only one object is enabled', () => {
    assert.equal(
      resolveTopBarStatus({
        projectDirty: false,
        multiModelEditing: false,
      }),
      null,
    )
  })
})
