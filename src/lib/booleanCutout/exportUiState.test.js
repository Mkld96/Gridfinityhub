import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  ExportPhase,
  getExportButtonLabel,
  isExportInProgress,
} from './exportUiState.js'

describe('exportUiState multi-object phases', () => {
  it('shows per-cutter progress labels', () => {
    const label = getExportButtonLabel(ExportPhase.PREPARING_CUTTER, {
      cutterIndex: 2,
      cutterTotal: 5,
    })

    assert.equal(label, 'Preparing cutter 2 of 5…')
  })

  it('treats all export phases as in progress', () => {
    assert.equal(isExportInProgress(ExportPhase.PREPARING_BLANK), true)
    assert.equal(isExportInProgress(ExportPhase.SUBTRACTING_CUTOUTS), true)
    assert.equal(isExportInProgress(ExportPhase.BUILDING_STL), true)
    assert.equal(isExportInProgress(ExportPhase.DOWNLOADING), true)
    assert.equal(isExportInProgress(ExportPhase.IDLE), false)
  })
})
