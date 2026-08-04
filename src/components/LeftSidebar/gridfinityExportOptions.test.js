import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const gridfinitySettingsSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'GridfinitySettings.jsx'),
  'utf8',
)
const gridfinitySettingsCss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'GridfinitySettings.css'),
  'utf8',
)
const exportSnapshotSource = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../lib/booleanCutout/buildMultiObjectExportSnapshot.js',
  ),
  'utf8',
)
const exportJobSource = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../lib/booleanCutout/runExactExportJob.js',
  ),
  'utf8',
)

describe('gridfinity export options audit', () => {
  it('does not render a sidebar Export options section', () => {
    assert.ok(!gridfinitySettingsSource.includes('Export options'))
    assert.ok(!gridfinitySettingsSource.includes('Finger clearance'))
    assert.ok(!gridfinitySettingsSource.includes("update('heightMm'"))
    assert.ok(!gridfinitySettingsSource.includes("update('fingerClearanceMm'"))
  })

  it('keeps export-driving controls in the main Gridfinity panel', () => {
    assert.ok(gridfinitySettingsSource.includes('previewWallHeightMm'))
    assert.ok(gridfinitySettingsSource.includes('previewObjectRecessMm'))
    assert.ok(gridfinitySettingsSource.includes('previewClearanceMm'))
    assert.ok(gridfinitySettingsSource.includes('SliderNumberField'))
  })

  it('exports only preview wall height and placement fields, not legacy sidebar fields', () => {
    assert.ok(exportSnapshotSource.includes('previewWallHeightMm'))
    assert.ok(exportSnapshotSource.includes('previewClearanceMm'))
    assert.ok(exportSnapshotSource.includes('previewObjectRecessMm'))
    assert.ok(!exportSnapshotSource.includes('heightMm'))
    assert.ok(!exportSnapshotSource.includes('fingerClearanceMm'))
    assert.ok(exportJobSource.includes('previewWallHeightMm'))
    assert.ok(!exportJobSource.includes('fingerClearanceMm'))
  })

  it('wraps advanced section summaries safely within the sidebar', () => {
    assert.ok(gridfinitySettingsCss.includes('.gridfinity-settings__advanced-summary'))
    assert.ok(gridfinitySettingsCss.includes('overflow-wrap: anywhere'))
    assert.ok(gridfinitySettingsCss.includes('max-width: 100%'))
  })
})
