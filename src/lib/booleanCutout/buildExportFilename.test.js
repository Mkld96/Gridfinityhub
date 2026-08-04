import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  buildExportFilename,
  sanitizeModelStem,
} from './buildExportFilename.js'

describe('buildExportFilename', () => {
  it('builds gridfinity grid and model stem filenames', () => {
    assert.equal(
      buildExportFilename('Rounded Cylenders.stl', 2, 2),
      'gridfinity_2x2_rounded-cylenders.stl',
    )
    assert.equal(
      buildExportFilename('My Model (1).STL', 3, 1),
      'gridfinity_3x1_my-model-1.stl',
    )
  })

  it('builds multi-object cutout filenames', () => {
    assert.equal(
      buildExportFilename('ignored.stl', 2, 3, { multiObject: true }),
      'gridfinity_2x3_multi-cutout.stl',
    )
  })

  it('falls back when the model name has no usable stem', () => {
    assert.equal(buildExportFilename('', 2, 2), 'gridfinity_2x2_cutout.stl')
    assert.equal(buildExportFilename('   ', 2, 2), 'gridfinity_2x2_cutout.stl')
    assert.equal(buildExportFilename('---', 2, 2), 'gridfinity_2x2_cutout.stl')
  })

  it('sanitizes stems without repeated hyphens', () => {
    assert.equal(sanitizeModelStem('foo   bar.stl'), 'foo-bar')
    assert.equal(sanitizeModelStem('a---b.stl'), 'a-b')
  })

  it('uses project name for STL filenames when provided', () => {
    assert.equal(
      buildExportFilename('ignored.stl', 2, 2, { projectName: 'Phone Holder' }),
      'Phone Holder.stl',
    )
    assert.equal(
      buildExportFilename('ignored.stl', 2, 2, {
        projectName: 'Phone: Holder / Test?',
      }),
      'Phone Holder Test.stl',
    )
  })
})
