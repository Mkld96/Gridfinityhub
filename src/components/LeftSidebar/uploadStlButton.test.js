import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const uploadStlButtonSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'UploadStlButton.jsx'),
  'utf8',
)
const uploadStlButtonCss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'UploadStlButton.css'),
  'utf8',
)
const leftSidebarSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'LeftSidebar.jsx'),
  'utf8',
)
const temporaryStatusSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../hooks/useTemporaryStatus.js'),
  'utf8',
)

describe('UploadStlButton temporary status', () => {
  it('uses the shared temporary-status hook for upload feedback', () => {
    assert.ok(uploadStlButtonSource.includes("from '../../hooks/useTemporaryStatus.js'"))
    assert.ok(uploadStlButtonSource.includes('useTemporaryStatus()'))
    assert.ok(uploadStlButtonSource.includes("showSuccess('Model uploaded')"))
    assert.ok(uploadStlButtonSource.includes('showError('))
  })

  it('does not keep a persistent loaded-model count message', () => {
    assert.ok(!uploadStlButtonSource.includes('loadedModelCount'))
    assert.ok(!uploadStlButtonSource.includes('formatLoadedModelStatus'))
    assert.ok(!uploadStlButtonSource.includes('models loaded'))
    assert.ok(!leftSidebarSource.includes('loadedModelCount'))
  })

  it('does not use window.alert for upload errors', () => {
    assert.ok(!uploadStlButtonSource.includes('window.alert'))
  })

  it('renders success and error feedback with appropriate accessibility', () => {
    assert.ok(uploadStlButtonSource.includes('aria-live="polite"'))
    assert.ok(uploadStlButtonSource.includes('role="alert"'))
    assert.ok(uploadStlButtonSource.includes('upload-stl__status--error'))
  })

  it('only renders the status row while a message is active', () => {
    assert.ok(uploadStlButtonSource.includes('{statusMessage ? ('))
    assert.ok(!uploadStlButtonSource.includes('upload-stl__filename'))
  })

  it('keeps upload status layout constrained within the sidebar', () => {
    assert.ok(uploadStlButtonCss.includes('max-width: 100%'))
    assert.ok(uploadStlButtonCss.includes('min-width: 0'))
    assert.ok(uploadStlButtonCss.includes('box-sizing: border-box'))
    assert.ok(uploadStlButtonCss.includes('overflow-wrap: anywhere'))
  })
})

describe('useTemporaryStatus timer behavior', () => {
  it('auto-dismisses success messages after three seconds', () => {
    assert.ok(temporaryStatusSource.includes('SUCCESS_DISPLAY_MS = 3000'))
    assert.ok(temporaryStatusSource.includes('setTimeout'))
    assert.ok(temporaryStatusSource.includes('clearStatusTimer'))
  })

  it('clears the timer on unmount and keeps errors persistent', () => {
    assert.ok(temporaryStatusSource.includes('useEffect'))
    assert.ok(temporaryStatusSource.includes("tone: 'error'"))
    const showErrorStart = temporaryStatusSource.indexOf('const showError')
    const showErrorEnd = temporaryStatusSource.indexOf('useEffect', showErrorStart)
    const errorBlock = temporaryStatusSource.slice(showErrorStart, showErrorEnd)
    assert.ok(!errorBlock.includes('setTimeout'))
  })
})
