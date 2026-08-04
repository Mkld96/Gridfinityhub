import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  buildPersistentModelStatusRows,
  buildSupplementalStatusRows,
} from './buildSidebarStatusRows.js'

describe('buildSidebarStatusRows', () => {
  it('keeps persistent model rows from the pre-change Status section', () => {
    assert.deepEqual(buildPersistentModelStatusRows(false), [
      {
        message: 'Waiting for an STL upload.',
        variant: 'idle',
        ariaLive: 'polite',
        role: 'status',
      },
    ])
    assert.equal(buildPersistentModelStatusRows(true).length, 2)
    assert.equal(
      buildPersistentModelStatusRows(true)[0].message,
      'Model loaded and oriented on the build plate',
    )
  })

  it('adds unsaved and saved rows without replacing persistent rows', () => {
    const dirtyRows = buildSupplementalStatusRows({ projectDirty: true })
    assert.ok(dirtyRows.some((row) => row.message === 'Unsaved changes'))
    assert.ok(dirtyRows.some((row) => row.variant === 'warning'))

    const savedRows = buildSupplementalStatusRows({ projectDirty: false })
    assert.ok(savedRows.some((row) => row.message === 'Saved'))
    assert.ok(savedRows.some((row) => row.variant === 'ok'))
  })

  it('suppresses duplicate Project saved when persistent Saved row is shown', () => {
    const rows = buildSupplementalStatusRows({
      statusMessage: 'Project saved',
      statusTone: 'success',
      projectDirty: false,
    })
    assert.ok(!rows.some((row) => row.message === 'Project saved'))
    assert.ok(rows.some((row) => row.message === 'Saved'))
    assert.equal(rows.filter((row) => row.message === 'Saved').length, 1)
  })

  it('keeps non-duplicate temporary success messages', () => {
    const rows = buildSupplementalStatusRows({
      statusMessage: 'Project opened',
      statusTone: 'success',
      projectDirty: false,
    })
    assert.ok(rows.some((row) => row.message === 'Project opened'))
    assert.ok(rows.some((row) => row.message === 'Saved'))
  })

  it('shows unsaved state while dirty even if a stale save message exists', () => {
    const rows = buildSupplementalStatusRows({
      statusMessage: 'Project saved',
      statusTone: 'success',
      projectDirty: true,
    })
    assert.ok(rows.some((row) => row.message === 'Project saved'))
    assert.ok(rows.some((row) => row.message === 'Unsaved changes'))
    assert.ok(!rows.some((row) => row.message === 'Saved'))
  })

  it('prefers error tone for persistent failures', () => {
    const rows = buildSupplementalStatusRows({
      statusMessage: 'Could not open project.',
      statusTone: 'error',
      projectDirty: true,
    })
    const errorRow = rows.find((row) => row.variant === 'error')
    assert.equal(errorRow?.message, 'Could not open project.')
    assert.equal(errorRow?.temporary, false)
  })

  it('includes multi-model rows as supplemental status', () => {
    const rows = buildSupplementalStatusRows({ multiModelEditing: true })
    assert.ok(rows.some((row) => row.message === 'Multi-model editing'))
  })
})
