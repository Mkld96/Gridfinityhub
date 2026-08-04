import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const buildCutterSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'buildCutterTriangleMesh.js'),
  'utf8',
)
const prepareExportSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'prepareExportCutters.js'),
  'utf8',
)

describe('buildCutterTriangleMesh orientation cache key', () => {
  it('uses viewRevision for worker cutter cache, not meshRevision', () => {
    assert.ok(
      !buildCutterSource.includes('object.meshRevision ?? object.viewRevision'),
    )
    assert.ok(buildCutterSource.includes('viewRevision: object.viewRevision ?? 0'))
    assert.equal(
      prepareExportSource.includes('viewRevision: object.viewRevision'),
      true,
    )
  })
})
