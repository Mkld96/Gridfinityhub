import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildProjectFileDownloadName,
  buildStlDownloadName,
  sanitizeFilename,
} from './sanitizeFilename.js'

describe('sanitizeFilename', () => {
  it('removes Windows-invalid characters and trailing periods', () => {
    assert.equal(sanitizeFilename('Phone: Holder / Test?'), 'Phone Holder Test')
    assert.equal(sanitizeFilename('Phone Holder...'), 'Phone Holder')
    assert.equal(sanitizeFilename('Name   With   Spaces'), 'Name With Spaces')
  })

  it('falls back when sanitization becomes empty', () => {
    assert.equal(sanitizeFilename('<>:"/\\|?*'), 'Untitled project')
    assert.equal(sanitizeFilename('   ', 'My Project'), 'My Project')
  })

  it('builds project and STL download names', () => {
    assert.equal(buildProjectFileDownloadName('Phone Holder'), 'Phone Holder.gfh.json')
    assert.equal(buildStlDownloadName('Phone Holder'), 'Phone Holder.stl')
    assert.equal(
      buildProjectFileDownloadName('Phone: Holder / Test?'),
      'Phone Holder Test.gfh.json',
    )
  })
})
