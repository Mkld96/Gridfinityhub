import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const topBarSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'TopBar.jsx'),
  'utf8',
)
const rightSidebarSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../RightSidebar/RightSidebar.jsx'),
  'utf8',
)
const modelAnalysisSource = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../RightSidebar/ModelAnalysisStatus.jsx',
  ),
  'utf8',
)
const projectNameSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'ProjectNameField.jsx'),
  'utf8',
)

describe('topBarLayout', () => {
  it('renders ProjectNameField inside the left brand group', () => {
    const brandStart = topBarSource.indexOf('className="top-bar__brand"')
    const rightStart = topBarSource.indexOf('className="top-bar__right"')
    assert.ok(brandStart >= 0)
    assert.ok(rightStart > brandStart)
    const brandSection = topBarSource.slice(brandStart, rightStart)
    assert.ok(brandSection.includes('<ProjectNameField'))
    assert.ok(!brandSection.includes('Unsaved changes'))
  })

  it('does not render ProjectNameField in the right controls group', () => {
    const rightStart = topBarSource.indexOf('className="top-bar__right"')
    assert.ok(rightStart >= 0)
    const rightSection = topBarSource.slice(rightStart)
    const projectNameIndex = rightSection.indexOf('<ProjectNameField')
    assert.equal(projectNameIndex, -1)
  })

  it('does not render status or unsaved changes in TopBar', () => {
    assert.ok(!topBarSource.includes('top-bar__status'))
    assert.ok(!topBarSource.includes('Unsaved changes'))
    assert.ok(!topBarSource.includes('projectDirty'))
    assert.ok(!topBarSource.includes('statusMessage'))
  })

  it('keeps action buttons in the right cluster only', () => {
    const actionsIndex = topBarSource.indexOf('className="top-bar__actions"')
    const undoIndex = topBarSource.indexOf('aria-label="Undo"')
    const rightStart = topBarSource.indexOf('className="top-bar__right"')
    assert.ok(actionsIndex > rightStart)
    assert.ok(undoIndex > actionsIndex)
  })

  it('does not render a visible Project label prefix', () => {
    assert.ok(!projectNameSource.includes('project-name-field__label'))
    assert.ok(!projectNameSource.includes('>Project<'))
    assert.ok(!topBarSource.includes('>Project<'))
  })
})

describe('sidebarStatusLayout', () => {
  it('renders status messages under the Status heading in RightSidebar', () => {
    assert.ok(rightSidebarSource.includes('sidebar__section-title">Status</h3>'))
    assert.ok(rightSidebarSource.includes('<ModelAnalysisStatus'))
    assert.ok(rightSidebarSource.includes('statusMessage'))
    assert.ok(rightSidebarSource.includes('projectDirty'))
  })

  it('keeps persistent model rows alongside supplemental status rows', () => {
    assert.ok(modelAnalysisSource.includes('buildPersistentModelStatusRows'))
    assert.ok(modelAnalysisSource.includes('buildSupplementalStatusRows'))
    assert.ok(modelAnalysisSource.includes('model-analysis-status__item'))
  })
})
