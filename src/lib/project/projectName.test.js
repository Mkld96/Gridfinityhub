import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  commitProjectNameValue,
  DEFAULT_PROJECT_NAME,
  MAX_PROJECT_NAME_LENGTH,
  normalizeProjectName,
} from './projectName.js'

describe('projectName', () => {
  it('uses the default untitled name', () => {
    assert.equal(normalizeProjectName(''), DEFAULT_PROJECT_NAME)
    assert.equal(normalizeProjectName('   '), DEFAULT_PROJECT_NAME)
  })

  it('trims and preserves readable punctuation', () => {
    assert.equal(normalizeProjectName('  Phone Holder (v2)  '), 'Phone Holder (v2)')
  })

  it('limits maximum length', () => {
    const longName = 'A'.repeat(MAX_PROJECT_NAME_LENGTH + 20)
    assert.equal(normalizeProjectName(longName).length, MAX_PROJECT_NAME_LENGTH)
  })

  it('commits blank names to the previous valid value', () => {
    assert.equal(commitProjectNameValue('   ', 'Phone Holder'), 'Phone Holder')
    assert.equal(commitProjectNameValue('', DEFAULT_PROJECT_NAME), DEFAULT_PROJECT_NAME)
  })
})
