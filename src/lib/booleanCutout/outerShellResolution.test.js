import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  OUTER_SHELL_MAX_RESOLUTION,
  OUTER_SHELL_MIN_RESOLUTION,
  OUTER_SHELL_TARGET_CELL_SIZE_MM,
  computeOuterShellCellSizeMm,
  resolveOuterShellResolution,
  resolveOuterShellResolutionDetails,
} from './outerShellResolution.js'

describe('outerShellResolution', () => {
  it('chooses adaptive resolution from target cell size for medium models', () => {
    const geometry = new THREE.BoxGeometry(40, 40, 40)
    const details = resolveOuterShellResolutionDetails(geometry)
    geometry.dispose()

    assert.equal(details.idealResolution, Math.round(40 / OUTER_SHELL_TARGET_CELL_SIZE_MM))
    assert.ok(details.chosenResolution >= OUTER_SHELL_MIN_RESOLUTION)
    assert.ok(details.chosenResolution <= OUTER_SHELL_MAX_RESOLUTION)
    assert.ok(details.chosenResolution <= details.idealResolution)
  })

  it('clamps small models to minimum resolution with finer cells than target', () => {
    const geometry = new THREE.BoxGeometry(10, 10, 10)
    const resolution = resolveOuterShellResolution(geometry)
    const cellSize = computeOuterShellCellSizeMm(geometry, resolution)
    geometry.dispose()

    assert.equal(resolution, OUTER_SHELL_MIN_RESOLUTION)
    assert.ok(cellSize < OUTER_SHELL_TARGET_CELL_SIZE_MM)
  })

  it('never exceeds maximum resolution', () => {
    const geometry = new THREE.BoxGeometry(500, 500, 500)
    const details = resolveOuterShellResolutionDetails(geometry)
    geometry.dispose()

    assert.ok(details.chosenResolution <= OUTER_SHELL_MAX_RESOLUTION)
    assert.equal(details.clampedByBudget, true)
  })
})
